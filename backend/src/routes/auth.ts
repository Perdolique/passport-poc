// oxlint-disable complexity
import { Hono } from 'hono'
import type { AppContext } from '../types'

import { generateRandomString, generateCodeVerifier, generateCodeChallenge } from '../lib/crypto'
import { buildTwitchAuthUrl, exchangeTwitchCode, getTwitchUser } from '../lib/twitch'
import { createSession, validateSessionToken, deleteSession } from '../lib/session'
import { insertUserWithGeneratedNickname, NicknameGenerationError } from '../lib/nickname'
import {
  setSessionCookie,
  setOAuthStateCookies,
  getOAuthStateCookies,
  clearOAuthStateCookies,
  getSessionToken,
  clearSessionCookie,
} from '../lib/cookies'

import { isProviderActive } from '../lib/auth-providers'
import { handleOAuthLogin, handleOAuthLink } from '../lib/oauth-flows'
import { AccountLinkError } from '../lib/account-link-error'

const auth = new Hono<AppContext>()

function hasControlCharacters(value: string): boolean {
  for (const char of value) {
    const codePoint = char.codePointAt(0) ?? 0
    const isAsciiControl = codePoint >= 0 && codePoint <= 31
    const isDeleteChar = codePoint === 127

    if (isAsciiControl || isDeleteChar) {
      return true
    }
  }

  return false
}

function getSafeOAuthRedirectPath(redirectParam: string, frontendUrl: string): string | null {
  const localOrigin = 'http://localhost'
  let parsedRedirect: URL | undefined = undefined

  try {
    parsedRedirect = new URL(redirectParam, localOrigin)
  } catch {
    return null
  }

  // Reject absolute URLs and only allow local path redirects.
  if (parsedRedirect.origin !== localOrigin || parsedRedirect.pathname !== '/oauth/authorize') {
    return null
  }

  const responseType = parsedRedirect.searchParams.get('response_type')
  const clientId = parsedRedirect.searchParams.get('client_id')
  const redirectUri = parsedRedirect.searchParams.get('redirect_uri')

  if (
    responseType !== 'code' ||
    clientId === null ||
    clientId === '' ||
    redirectUri === null ||
    redirectUri === ''
  ) {
    return null
  }

  const frontendAuthorizeUrl = new URL('/api/oauth/authorize', frontendUrl)
  frontendAuthorizeUrl.search = parsedRedirect.search

  return frontendAuthorizeUrl.pathname + frontendAuthorizeUrl.search
}

function getSafeFrontendRedirectPath(redirectParam: string): string | null {
  const hasControlChars = hasControlCharacters(redirectParam)

  if (hasControlChars) {
    return null
  }

  const startsWithProtocolRelative = redirectParam.startsWith('//')

  if (startsWithProtocolRelative) {
    return null
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(redirectParam)

  if (hasScheme) {
    return null
  }

  const localOrigin = 'http://localhost'
  let parsedRedirect: URL | undefined = undefined

  try {
    parsedRedirect = new URL(redirectParam, localOrigin)
  } catch {
    return null
  }

  if (parsedRedirect.origin !== localOrigin) {
    return null
  }

  const isPathAbsolute = parsedRedirect.pathname.startsWith('/')

  if (!isPathAbsolute) {
    return null
  }

  return parsedRedirect.pathname + parsedRedirect.search + parsedRedirect.hash
}

/**
 * GET /auth/login
 * Redirect users to Passport frontend login page and preserve OAuth authorize context.
 */
auth.get('/login', (context) => {
  const redirectParam = context.req.query('redirect')

  if (redirectParam === undefined || redirectParam === null || redirectParam === '') {
    return context.json({ error: 'invalid_request', description: 'Missing redirect parameter' }, 400)
  }

  const frontendUrl = context.env.FRONTEND_URL ?? 'http://localhost:1487'
  const safeRedirectPath = getSafeOAuthRedirectPath(redirectParam, frontendUrl)

  if (safeRedirectPath === null) {
    return context.json({ error: 'invalid_request', description: 'Invalid redirect parameter' }, 400)
  }

  const loginUrl = new URL('/login', frontendUrl)
  loginUrl.searchParams.set('redirect', safeRedirectPath)

  return context.redirect(loginUrl.toString())
})

/**
 * POST /auth/anonymous
 * Create an anonymous user account and session
 */
auth.post('/anonymous', async (context) => {
  const db = context.get('dbHttp')

  // Check if anonymous auth is enabled
  if (!(await isProviderActive(db, 'anonymous'))) {
    return context.json({ error: 'Anonymous authentication is disabled' }, 403)
  }

  // Create anonymous user
  let userId: string | null = null

  try {
    const createdUser = await insertUserWithGeneratedNickname(db)
    userId = createdUser.id
  } catch (error) {
    if (error instanceof NicknameGenerationError) {
      return context.json({ error: 'Failed to generate nickname' }, 500)
    }

    throw error
  }

  if (userId === null) {
    throw new Error('Failed to create anonymous user')
  }

  // Create session
  const { sessionToken, expiresAt } = await createSession(db, userId)

  // Set session cookie
  setSessionCookie(context, sessionToken)

  return context.json({
    userId,
    isAnonymous: true,
    expiresAt: expiresAt.toISOString(),
  })
})

/**
 * GET /auth/twitch
 * Initiate Twitch OAuth flow with PKCE
 *
 * Query params:
 * - link: if "true", will link Twitch to existing authenticated account instead of creating new
 */
auth.get('/twitch', async (context) => {
  const db = context.get('dbHttp')
  const { TWITCH_CLIENT_ID, TWITCH_REDIRECT_URI } = context.env

  // Check if Twitch provider is enabled
  if (!(await isProviderActive(db, 'twitch'))) {
    return context.json({ error: 'Twitch authentication is disabled' }, 403)
  }

  const linkMode = context.req.query('link') === 'true'
  const redirectParam = context.req.query('redirect')
  let safeRedirectPath: string | null = null

  if (redirectParam !== undefined && redirectParam !== null && redirectParam !== '') {
    const parsedRedirect = getSafeFrontendRedirectPath(redirectParam)

    if (parsedRedirect === null) {
      return context.json({ error: 'invalid_request', description: 'Invalid redirect parameter' }, 400)
    }

    safeRedirectPath = parsedRedirect
  }

  // Generate PKCE values
  const state = generateRandomString(32)
  const codeVerifier = generateCodeVerifier()
  const codeChallenge = await generateCodeChallenge(codeVerifier)

  // Store state and verifier in cookies
  setOAuthStateCookies(context, {
    state,
    verifier: codeVerifier,
    linkMode,
    redirect: safeRedirectPath ?? undefined,
  })

  // Build authorization URL
  const authUrl = buildTwitchAuthUrl({
    clientId: TWITCH_CLIENT_ID,
    redirectUri: TWITCH_REDIRECT_URI,
    state,
    codeChallenge,
  })

  return context.redirect(authUrl)
})

/**
 * GET /auth/twitch/callback
 * Handle Twitch OAuth callback
 *
 * Supports two modes:
 * 1. Login/Register: Creates new user or logs in existing (default)
 * 2. Link: Links Twitch to currently authenticated user (when oauth_link_mode cookie is set)
 */
auth.get('/twitch/callback', async (context) => {
  const { TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET, TWITCH_REDIRECT_URI } = context.env
  const db = context.get('dbHttp')
  const dbWs = context.get('dbWs')

  // Get query parameters
  const code = context.req.query('code')
  const stateParam = context.req.query('state')
  const error = context.req.query('error')

  // Handle OAuth errors
  if (error !== undefined && error !== null && error !== '') {
    const errorDescription = context.req.query('error_description') ?? 'Unknown error'
    return context.json({ error, description: errorDescription }, 400)
  }

  if (
    code === undefined ||
    code === null ||
    code === '' ||
    stateParam === undefined ||
    stateParam === null ||
    stateParam === ''
  ) {
    return context.json({ error: 'Missing code or state parameter' }, 400)
  }

  // Get and validate OAuth cookies
  const { state, verifier, linkMode, redirect } = getOAuthStateCookies(context)

  if (state === undefined || state === null || state !== stateParam) {
    return context.json({ error: 'Invalid state parameter' }, 400)
  }

  if (verifier === undefined || verifier === null) {
    return context.json({ error: 'Missing code verifier' }, 400)
  }

  // Clean up OAuth cookies
  clearOAuthStateCookies(context)

  // If in link mode, verify user is authenticated
  let currentUserId: string | null = null

  if (linkMode) {
    const sessionToken = getSessionToken(context)

    if (sessionToken !== null) {
      const session = await validateSessionToken(db, sessionToken)
      currentUserId = session?.userId ?? null
    }

    if (currentUserId === null) {
      return context.json({ error: 'Authentication required for linking' }, 401)
    }
  }

  try {
    // Exchange code for tokens
    const tokens = await exchangeTwitchCode({
      code,
      clientId: TWITCH_CLIENT_ID,
      clientSecret: TWITCH_CLIENT_SECRET,
      redirectUri: TWITCH_REDIRECT_URI,
      codeVerifier: verifier,
    })

    // Get Twitch user info
    const twitchUser = await getTwitchUser({
      accessToken: tokens.access_token,
      clientId: TWITCH_CLIENT_ID,
    })

    // Prepare OAuth account data
    const accountData = {
      providerId: 'twitch' as const,
      providerDisplayName: twitchUser.display_name,
      providerLogin: twitchUser.login,
      providerProfileImageUrl: twitchUser.profile_image_url,
      providerUserId: twitchUser.id,
    }

    if (linkMode && currentUserId !== null) {
      // Link mode: attach Twitch to existing user
      try {
        await handleOAuthLink(db, currentUserId, accountData)
      } catch (error) {
        if (error instanceof AccountLinkError && error.code === 'ACCOUNT_ALREADY_LINKED') {
          return context.json({ error: 'This Twitch account is already linked to another user' }, 409)
        }
        throw error
      }
    } else {
      // Login mode: create or login user
      const userId = await handleOAuthLogin(db, dbWs, accountData)

      // Create session
      const { sessionToken } = await createSession(db, userId)
      setSessionCookie(context, sessionToken)
    }

    // Redirect to frontend callback page
    const frontendUrl = context.env.FRONTEND_URL ?? 'http://localhost:1487'
    const callbackUrl = new URL('/auth/callback', frontendUrl)

    // Add redirect parameter if it was provided
    if (redirect !== undefined && redirect !== null && redirect !== '') {
      callbackUrl.searchParams.set('redirect', redirect)
    }

    return context.redirect(callbackUrl.toString())
  } catch (error) {
    // oxlint-disable-next-line no-console
    console.error('Twitch OAuth error:', error)
    return context.json({ error: 'Authentication failed' }, 500)
  }
})

/**
 * GET /auth/session
 * Validate current session and return user info
 */
auth.get('/session', async (context) => {
  const db = context.get('dbHttp')

  // Get session token from cookie or Authorization header
  const sessionToken = getSessionToken(context)

  if (sessionToken === null) {
    return context.json({ error: 'No session token provided' }, 401)
  }

  // Validate session
  const session = await validateSessionToken(db, sessionToken)

  if (!session) {
    return context.json({ error: 'Invalid or expired session' }, 401)
  }

  if (!session.user) {
    return context.json({ error: 'User not found' }, 401)
  }

  // Get Twitch account if linked
  const twitchAccount = session.user?.oauthAccounts?.find((account) => account.providerId === 'twitch')
  let twitchUser = null

  if (twitchAccount !== undefined && twitchAccount !== null) {
    const login = twitchAccount.providerLogin
    const displayName = twitchAccount.providerDisplayName
    const profileImageUrl = twitchAccount.providerProfileImageUrl
    const hasSnapshot =
      login !== null &&
      login !== undefined &&
      displayName !== null &&
      displayName !== undefined &&
      profileImageUrl !== null &&
      profileImageUrl !== undefined

    if (hasSnapshot) {
      twitchUser = {
        id: twitchAccount.providerUserId,
        login,
        displayName,
        profileImageUrl,
      }
    }
  }

  return context.json({
    id: session.userId,
    role: session.user.role,
    nickname: session.user.nickname,
    twitchUser,
  })
})

/**
 * POST /auth/logout
 * Invalidate current session
 */
auth.post('/logout', async (context) => {
  const db = context.get('dbHttp')

  const sessionToken = getSessionToken(context)

  if (sessionToken !== null) {
    await deleteSession(db, sessionToken)
  }

  // Clear session cookie
  clearSessionCookie(context)

  return context.json({ success: true })
})

export { auth }
