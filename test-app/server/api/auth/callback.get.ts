import { createError, defineEventHandler, getCookie, getQuery, sendRedirect } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import {
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  clearOAuthStateCookies,
  clearReturnToCookie,
  getReturnToCookie,
  setAccessTokenCookie,
  setRefreshTokenCookie,
} from '#server/utils/oauth'

interface TokenPayload {
  access_token: string;
  expires_in?: number;
  refresh_token?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function getQueryValue(value: unknown): string {
  if (typeof value === 'string') {
    return value
  }

  if (Array.isArray(value) && typeof value[0] === 'string') {
    return value[0]
  }

  return ''
}

function parseTokenPayload(value: unknown): TokenPayload | null {
  if (!isRecord(value)) {
    return null
  }

  const {
    access_token: accessToken,
    expires_in: expiresIn,
    refresh_token: refreshToken,
  } = value

  if (typeof accessToken !== 'string' || accessToken === '') {
    return null
  }

  return {
    access_token: accessToken,
    expires_in: typeof expiresIn === 'number' ? expiresIn : undefined,
    refresh_token: typeof refreshToken === 'string' ? refreshToken : undefined,
  }
}

function parseReturnToPath(value: string | null): string {
  if (value === null || !value.startsWith('/') || value.startsWith('//')) {
    return '/'
  }

  const queryIndex = value.indexOf('?')
  const path = queryIndex === -1 ? value : value.slice(0, queryIndex)

  if (path === '') {
    return '/'
  }

  return value
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const code = getQueryValue(query.code)
  const state = getQueryValue(query.state)

  if (code === '' || state === '') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing code or state query parameter',
    })
  }

  const storedState = getCookie(event, OAUTH_STATE_COOKIE) ?? ''
  const codeVerifier = getCookie(event, OAUTH_VERIFIER_COOKIE) ?? ''

  if (storedState === '' || storedState !== state || codeVerifier === '') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid OAuth state',
    })
  }

  clearOAuthStateCookies(event)

  const config = useRuntimeConfig(event)
  const tokenUrl = new URL('/oauth/token', config.passportBaseUrl)
  const tokenBody = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.passportRedirectUri,
    client_id: config.passportClientId,
    client_secret: config.passportClientSecret,
    code_verifier: codeVerifier,
  })

  const tokenResponse = await fetch(tokenUrl.toString(), {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: tokenBody.toString(),
  })

  if (!tokenResponse.ok) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Token exchange failed',
    })
  }

  const tokenPayloadData: unknown = await tokenResponse.json()
  const tokenPayload = parseTokenPayload(tokenPayloadData)

  if (tokenPayload === null) {
    throw createError({
      statusCode: 502,
      statusMessage: 'Token response is missing access_token',
    })
  }

  if (typeof tokenPayload.refresh_token !== 'string' || tokenPayload.refresh_token === '') {
    throw createError({
      statusCode: 502,
      statusMessage: 'Token response is missing refresh_token',
    })
  }

  setAccessTokenCookie(event, tokenPayload.access_token, tokenPayload.expires_in)
  setRefreshTokenCookie(event, tokenPayload.refresh_token)

  const returnToPath = parseReturnToPath(getReturnToCookie(event))
  clearReturnToCookie(event)

  return sendRedirect(event, returnToPath, 302)
})
