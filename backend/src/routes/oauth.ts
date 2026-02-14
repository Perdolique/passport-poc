// oxlint-disable complexity, max-lines
import { Hono, type Context } from 'hono'
import { and, eq } from 'drizzle-orm'
import { getCookie } from 'hono/cookie'
import * as v from 'valibot'
import type { AppContext } from '../types'
import { authorizationCodes, accessTokens, refreshTokens, type oauthClients } from '../db/schema'

import {
  generateId,
  generateRandomString,
  hashString,
  verifyCodeChallenge,
  verifyHash,
} from '../lib/crypto'

import type { Database } from '../db/client'
import { LEGACY_SESSION_COOKIE, SESSION_COOKIE } from '../lib/cookies'
import { isUserAnonymous } from '../lib/user-utils'

const oauth = new Hono<AppContext>()

// Authorization code expiration (10 minutes)
const AUTH_CODE_EXPIRATION_MINUTES = 10

// Access token expiration (1 hour)
const ACCESS_TOKEN_EXPIRATION_HOURS = 1

// Refresh token expiration (30 days)
const REFRESH_TOKEN_EXPIRATION_DAYS = 30

const PKCE_VERIFIER_REGEX = /^[A-Za-z0-9\-._~]{43,128}$/
const PKCE_CHALLENGE_REGEX = /^[A-Za-z0-9\-._~]{43,128}$/

interface ParsedBodyResult {
  body: Record<string, string> | null;
  error: string | null;
}

interface RefreshFamilyScope {
  clientId: string;
  familyId: string;
  userId: string;
}

function isStrictOAuth21Enabled(context: Context<AppContext>): boolean {
  const rawValue = context.env?.SECURITY_STRICT_OAUTH21 ?? 'false'

  return rawValue === 'true'
}

function isValidPkceVerifier(verifier: string): boolean {
  return PKCE_VERIFIER_REGEX.test(verifier)
}

function isValidPkceChallenge(challenge: string): boolean {
  return PKCE_CHALLENGE_REGEX.test(challenge)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function toStringBody(rawBody: Record<string, unknown>): Record<string, string> {
  const bodyEntries: [string, string][] = []

  for (const [key, value] of Object.entries(rawBody)) {
    if (typeof value === 'string') {
      bodyEntries.push([key, value])
    }
  }

  return Object.fromEntries(bodyEntries)
}

/**
 * Helper to get current user from session
 */
async function getCurrentUser(context: Context<AppContext>) {
  const db = context.get('db')
  const primaryCookie = getCookie(context, SESSION_COOKIE)
  const sessionToken = primaryCookie ?? getCookie(context, LEGACY_SESSION_COOKIE)

  if (sessionToken === undefined || sessionToken === null) {
    return null
  }

  const tokenHash = await hashString(sessionToken)

  const session = await db.query.sessions.findFirst({
    where: { tokenHash },
    with: {
      user: {
        with: {
          oauthAccounts: true,
        },
      },
    },
  })

  if (!session || session.expiresAt < new Date()) {
    return null
  }

  return session.user
}

function expectsJsonResponse(context: Context<AppContext>): boolean {
  const accept = context.req.header('accept') ?? ''

  if (accept.includes('application/json')) {
    return true
  }

  if (accept.includes('text/html')) {
    return false
  }

  // Keep compatibility with API clients that do not set Accept explicitly.
  return true
}

async function parseTokenBody(context: Context<AppContext>): Promise<ParsedBodyResult> {
  const contentType = context.req.header('Content-Type') ?? ''
  const isJsonBody = contentType.includes('application/json')

  if (isJsonBody) {
    try {
      const rawBody: unknown = await context.req.json()

      if (!isRecord(rawBody)) {
        return {
          body: null,
          error: 'Invalid JSON body',
        }
      }

      const body = toStringBody(rawBody)

      return {
        body,
        error: null,
      }
    } catch {
      return {
        body: null,
        error: 'Invalid JSON body',
      }
    }
  }

  const formData = await context.req.parseBody()
  const body = toStringBody(formData)

  return {
    body,
    error: null,
  }
}

/**
 * Helper to validate client and redirect URI
 */
async function validateClient(
  db: Database,
  clientId: string,
  redirectUri: string
): Promise<{ valid: boolean; client?: typeof oauthClients.$inferSelect; error?: string }> {
  const client = await db.query.oauthClients.findFirst({
    where: { id: clientId },
  })

  if (!client) {
    return { valid: false, error: 'invalid_client' }
  }

  // Parse redirect URIs and validate with safe JSON parsing
  let parsedUris: unknown = undefined
  
  try {
    parsedUris = JSON.parse(client.redirectUris)
  } catch {
    return { valid: false, error: 'server_error' }
  }
  
  const redirectUrisSchema = v.array(v.string())
  const parseResult = v.safeParse(redirectUrisSchema, parsedUris)

  if (!parseResult.success) {
    return { valid: false, error: 'server_error' }
  }

  const allowedUris = parseResult.output

  if (!allowedUris.includes(redirectUri)) {
    return { valid: false, error: 'invalid_redirect_uri' }
  }

  return { valid: true, client }
}

async function authenticateOAuthClient(
  db: Database,
  clientId: string,
  clientSecret: string
): Promise<typeof oauthClients.$inferSelect | null> {
  const client = await db.query.oauthClients.findFirst({
    where: { id: clientId },
  })

  if (client === undefined || client === null) {
    return null
  }

  const isValidSecret = await verifyHash(clientSecret, client.clientSecretHash)

  if (!isValidSecret) {
    return null
  }

  return client
}

async function revokeRefreshTokenFamily(
  db: Database,
  scope: RefreshFamilyScope
): Promise<void> {
  const { familyId, clientId, userId } = scope
  const revokedAt = new Date()

  await db.update(refreshTokens).set({ revokedAt }).where(
    and(
      eq(refreshTokens.familyId, familyId),
      eq(refreshTokens.clientId, clientId),
      eq(refreshTokens.userId, userId),
    )
  )

  await db.delete(accessTokens).where(
    and(
      eq(accessTokens.clientId, clientId),
      eq(accessTokens.userId, userId),
    )
  )
}

/**
 * GET /oauth/authorize
 * OAuth2 Authorization endpoint
 *
 * Query params:
 * - response_type: must be "code"
 * - client_id: registered client ID
 * - redirect_uri: must match registered URI
 * - state: CSRF protection
 * - scope: requested scopes (optional)
 * - code_challenge: PKCE challenge
 * - code_challenge_method: must be "S256"
 */
oauth.get('/authorize', async (context) => {
  const db = context.get('db')
  const strictMode = isStrictOAuth21Enabled(context)

  // Parse query parameters
  const responseType = context.req.query('response_type')
  const clientId = context.req.query('client_id')
  const redirectUri = context.req.query('redirect_uri')
  const state = context.req.query('state')
  const scope = context.req.query('scope')
  const codeChallenge = context.req.query('code_challenge')
  const codeChallengeMethod = context.req.query('code_challenge_method')

  // Validate required parameters
  if (responseType !== 'code') {
    return context.json({ error: 'unsupported_response_type' }, 400)
  }

  if (clientId === undefined || clientId === null || clientId === '' || redirectUri === undefined || redirectUri === null || redirectUri === '') {
    return context.json({ error: 'invalid_request', description: 'Missing client_id or redirect_uri' }, 400)
  }

  if (strictMode && (state === undefined || state === null || state === '')) {
    return context.json({ error: 'invalid_request', description: 'Missing state' }, 400)
  }

  if (strictMode && (codeChallenge === undefined || codeChallenge === null || codeChallenge === '')) {
    return context.json({ error: 'invalid_request', description: 'Missing code_challenge' }, 400)
  }

  if (codeChallengeMethod !== undefined && codeChallengeMethod !== null && codeChallengeMethod !== '' && codeChallengeMethod !== 'S256') {
    return context.json({ error: 'invalid_request', description: 'Invalid code_challenge_method' }, 400)
  }

  const hasCodeChallenge = codeChallenge !== undefined && codeChallenge !== null && codeChallenge !== ''

  if (hasCodeChallenge && codeChallengeMethod !== 'S256') {
    return context.json({ error: 'invalid_request', description: 'Missing code_challenge_method' }, 400)
  }

  if (hasCodeChallenge && !isValidPkceChallenge(codeChallenge)) {
    return context.json({ error: 'invalid_request', description: 'Invalid code_challenge format' }, 400)
  }

  // Validate client and redirect URI
  const validation = await validateClient(db, clientId, redirectUri)

  if (!validation.valid) {
    // For security, don't redirect on client/redirect_uri errors
    return context.json({ error: validation.error }, 400)
  }

  // Check if user is authenticated
  const user = await getCurrentUser(context)

  if (!user) {
    // User not authenticated - return login required response
    // The client should redirect user to Passport login page
    // After login, user will be redirected back to /oauth/authorize with same params
    const loginUrl = new URL('/auth/login', context.req.url)
    const currentUrl = new URL(context.req.url)
    loginUrl.searchParams.set('redirect', currentUrl.pathname + currentUrl.search)

    if (!expectsJsonResponse(context)) {
      return context.redirect(loginUrl.toString())
    }

    return context.json({
      error: 'login_required',
      login_url: loginUrl.toString(),
    }, 401)
  }

  // User is authenticated - generate authorization code
  const code = generateRandomString(32)
  const codeHash = await hashString(code)
  const expiresAt = new Date(Date.now() + AUTH_CODE_EXPIRATION_MINUTES * 60 * 1000)

  await db.insert(authorizationCodes).values({
    id: generateId(),
    codeHash,
    clientId,
    userId: user.id,
    redirectUri,
    scope: scope ?? null,
    codeChallenge: codeChallenge ?? null,
    codeChallengeMethod: codeChallengeMethod ?? null,
    expiresAt,
  })

  // Redirect back to client with authorization code
  const redirectUrl = new URL(redirectUri)
  redirectUrl.searchParams.set('code', code)

  if (state !== null && state !== undefined && state !== '') {
    redirectUrl.searchParams.set('state', state)
  }

  return context.redirect(redirectUrl.toString())
})

/**
 * POST /oauth/token
 * OAuth2 Token endpoint
 */
oauth.post('/token', async (context) => {
  const db = context.get('db')
  const strictMode = isStrictOAuth21Enabled(context)
  const parsedBody = await parseTokenBody(context)

  if (parsedBody.error !== null || parsedBody.body === null) {
    return context.json({ error: 'invalid_request', description: parsedBody.error ?? 'Invalid body' }, 400)
  }

  const { body } = parsedBody
  const { grant_type, code, redirect_uri, client_id, client_secret, code_verifier, refresh_token } = body

  // Validate grant type
  if (grant_type !== 'authorization_code' && grant_type !== 'refresh_token') {
    return context.json({ error: 'unsupported_grant_type' }, 400)
  }

  // Validate client credentials (required for both grant types)
  if (!client_id || !client_secret) {
    return context.json({ error: 'invalid_request', description: 'Missing client credentials' }, 400)
  }

  const client = await authenticateOAuthClient(db, client_id, client_secret)

  if (client === null) {
    return context.json({ error: 'invalid_client' }, 401)
  }

  // Handle refresh_token grant type
  if (grant_type === 'refresh_token') {
    if (!refresh_token) {
      return context.json({ error: 'invalid_request', description: 'Missing refresh_token' }, 400)
    }

    const tokenHash = await hashString(refresh_token)

    const storedToken = await db.query.refreshTokens.findFirst({
      where: { tokenHash },
    })

    if (!storedToken) {
      return context.json({ error: 'invalid_grant', description: 'Invalid refresh token' }, 400)
    }

    // Verify token belongs to this client
    if (storedToken.clientId !== client_id) {
      return context.json({ error: 'invalid_grant' }, 400)
    }

    const isRevoked = storedToken.revokedAt !== null

    if (isRevoked) {
      await revokeRefreshTokenFamily(db, {
        familyId: storedToken.familyId,
        clientId: storedToken.clientId,
        userId: storedToken.userId,
      })
      return context.json({ error: 'invalid_grant', description: 'Refresh token reuse detected' }, 400)
    }

    // Check expiration
    if (storedToken.expiresAt < new Date()) {
      await db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.id, storedToken.id))
      return context.json({ error: 'invalid_grant', description: 'Refresh token expired' }, 400)
    }

    const tokens = await db.transaction(async (tx) => {
      const rotatedAt = new Date()
      const newAccessToken = generateRandomString(32)
      const accessTokenHash = await hashString(newAccessToken)
      const newRefreshToken = generateRandomString(32)
      const refreshTokenHash = await hashString(newRefreshToken)
      const accessExpiresAt = new Date(Date.now() + ACCESS_TOKEN_EXPIRATION_HOURS * 60 * 60 * 1000)
      const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRATION_DAYS * 24 * 60 * 60 * 1000)

      await tx.update(refreshTokens).set({ revokedAt: rotatedAt }).where(eq(refreshTokens.id, storedToken.id))

      await tx.insert(accessTokens).values({
        id: generateId(),
        tokenHash: accessTokenHash,
        clientId: client_id,
        userId: storedToken.userId,
        scope: storedToken.scope,
        expiresAt: accessExpiresAt,
      })

      await tx.insert(refreshTokens).values({
        id: generateId(),
        tokenHash: refreshTokenHash,
        clientId: client_id,
        userId: storedToken.userId,
        familyId: storedToken.familyId,
        rotatedFromId: storedToken.id,
        revokedAt: null,
        scope: storedToken.scope,
        expiresAt: refreshExpiresAt,
      })

      return {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        scope: storedToken.scope ?? '',
      }
    })

    return context.json({
      access_token: tokens.accessToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_EXPIRATION_HOURS * 60 * 60,
      refresh_token: tokens.refreshToken,
      scope: tokens.scope,
    })
  }

  // Handle authorization_code grant type
  if (!code || !redirect_uri) {
    return context.json({ error: 'invalid_request', description: 'Missing code or redirect_uri' }, 400)
  }

  // Find and validate authorization code
  const codeHash = await hashString(code)

  const authCode = await db.query.authorizationCodes.findFirst({
    where: { codeHash },
    with: { user: true },
  })

  if (!authCode) {
    return context.json({ error: 'invalid_grant', description: 'Invalid authorization code' }, 400)
  }

  // Verify code belongs to this client and redirect_uri matches
  if (authCode.clientId !== client_id || authCode.redirectUri !== redirect_uri) {
    return context.json({ error: 'invalid_grant' }, 400)
  }

  // Check expiration
  if (authCode.expiresAt < new Date()) {
    // Delete expired code
    await db.delete(authorizationCodes).where(eq(authorizationCodes.id, authCode.id))
    return context.json({ error: 'invalid_grant', description: 'Authorization code expired' }, 400)
  }

  const requiresVerifier =
    strictMode ||
    (authCode.codeChallenge !== null && authCode.codeChallenge !== undefined && authCode.codeChallenge !== '')

  if (requiresVerifier) {
    if (code_verifier === undefined || code_verifier === null || code_verifier === '') {
      return context.json({ error: 'invalid_grant', description: 'code_verifier required' }, 400)
    }

    if (!isValidPkceVerifier(code_verifier)) {
      return context.json({ error: 'invalid_grant', description: 'Invalid code_verifier format' }, 400)
    }
  }

  if (authCode.codeChallenge !== null && authCode.codeChallenge !== undefined && authCode.codeChallenge !== '') {
    const codeChallengeMethod = authCode.codeChallengeMethod ?? 'S256'

    if (codeChallengeMethod !== 'S256') {
      return context.json({ error: 'invalid_grant', description: 'Unsupported code_challenge_method' }, 400)
    }

    if (code_verifier === undefined || code_verifier === null || code_verifier === '') {
      return context.json({ error: 'invalid_grant', description: 'code_verifier required' }, 400)
    }

    const isValid = await verifyCodeChallenge(
      code_verifier,
      authCode.codeChallenge,
      codeChallengeMethod
    )

    if (!isValid) {
      return context.json({ error: 'invalid_grant', description: 'Invalid code_verifier' }, 400)
    }
  }

  try {
    const issuedTokens = await db.transaction(async (tx) => {
      const deletedAuthCode = await tx.delete(authorizationCodes).where(eq(authorizationCodes.id, authCode.id)).returning({
        id: authorizationCodes.id,
      })
      const hasDeletedAuthCode = deletedAuthCode.length > 0

      if (!hasDeletedAuthCode) {
        throw new Error('AUTH_CODE_ALREADY_USED')
      }

      const accessToken = generateRandomString(32)
      const accessTokenHash = await hashString(accessToken)
      const refreshToken = generateRandomString(32)
      const refreshTokenHash = await hashString(refreshToken)
      const accessExpiresAt = new Date(Date.now() + ACCESS_TOKEN_EXPIRATION_HOURS * 60 * 60 * 1000)
      const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRATION_DAYS * 24 * 60 * 60 * 1000)
      const familyId = generateId()

      await tx.insert(accessTokens).values({
        id: generateId(),
        tokenHash: accessTokenHash,
        clientId: client_id,
        userId: authCode.userId,
        scope: authCode.scope,
        expiresAt: accessExpiresAt,
      })

      await tx.insert(refreshTokens).values({
        id: generateId(),
        tokenHash: refreshTokenHash,
        clientId: client_id,
        userId: authCode.userId,
        familyId,
        rotatedFromId: null,
        revokedAt: null,
        scope: authCode.scope,
        expiresAt: refreshExpiresAt,
      })

      return {
        accessToken,
        refreshToken,
      }
    })

    return context.json({
      access_token: issuedTokens.accessToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_EXPIRATION_HOURS * 60 * 60,
      refresh_token: issuedTokens.refreshToken,
      scope: authCode.scope ?? '',
    })
  } catch (error) {
    const isCodeReuseError = error instanceof Error && error.message === 'AUTH_CODE_ALREADY_USED'

    if (isCodeReuseError) {
      return context.json({ error: 'invalid_grant', description: 'Authorization code already used' }, 400)
    }

    throw error
  }
})

/**
 * GET /oauth/userinfo
 * OAuth2 UserInfo endpoint - returns authenticated user information
 *
 * Requires Bearer token in Authorization header
 */
oauth.get('/userinfo', async (context) => {
  const db = context.get('db')

  // Get access token from Authorization header
  const authHeader = context.req.header('Authorization')

  if (authHeader === undefined || !authHeader.startsWith('Bearer ')) {
    return context.json({ error: 'invalid_token' }, 401)
  }

  const accessToken = authHeader.slice(7)
  const tokenHash = await hashString(accessToken)

  // Find access token
  const token = await db.query.accessTokens.findFirst({
    where: { tokenHash },

    with: {
      user: {
        with: {
          oauthAccounts: true,
        },
      },
    },
  })

  if (!token) {
    return context.json({ error: 'invalid_token' }, 401)
  }

  // Check expiration
  if (token.expiresAt < new Date()) {
    await db.delete(accessTokens).where(eq(accessTokens.id, token.id))
    return context.json({ error: 'invalid_token', description: 'Token expired' }, 401)
  }

  const { user } = token

  if (!user) {
    return context.json({ error: 'invalid_token' }, 401)
  }

  // Return user info
  return context.json({
    sub: user.id,
    nickname: user.nickname,
    is_anonymous: isUserAnonymous(user),
    created_at: user.createdAt.toISOString(),
  })
})

/**
 * POST /oauth/revoke
 * Revoke access or refresh token for authenticated OAuth client
 */
oauth.post('/revoke', async (context) => {
  const db = context.get('db')
  const parsedBody = await parseTokenBody(context)

  if (parsedBody.error !== null || parsedBody.body === null) {
    return context.json({ error: 'invalid_request', description: parsedBody.error ?? 'Invalid body' }, 400)
  }

  const { token, token_type_hint, client_id, client_secret } = parsedBody.body

  if (!client_id || !client_secret) {
    return context.json({ error: 'invalid_request', description: 'Missing client credentials' }, 400)
  }

  const client = await authenticateOAuthClient(db, client_id, client_secret)

  if (client === null) {
    return context.json({ error: 'invalid_client' }, 401)
  }

  if (!token) {
    // Per RFC 7009, return 200 even if token is missing
    return context.json({ success: true })
  }

  const tokenHash = await hashString(token)
  const isAccessHint = token_type_hint === 'access_token'
  const isRefreshHint = token_type_hint === 'refresh_token'
  const revokeAllTokenTypes = !isAccessHint && !isRefreshHint

  if (isAccessHint || revokeAllTokenTypes) {
    await db.delete(accessTokens).where(
      and(
        eq(accessTokens.tokenHash, tokenHash),
        eq(accessTokens.clientId, client_id),
      )
    )
  }

  if (isRefreshHint || revokeAllTokenTypes) {
    await db.update(refreshTokens).set({ revokedAt: new Date() }).where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        eq(refreshTokens.clientId, client_id),
      )
    )
  }

  return context.json({ success: true })
})

export { oauth }
