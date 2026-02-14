import { createError, defineEventHandler, getCookie } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  clearTokenCookies,
  setAccessTokenCookie,
  setRefreshTokenCookie,
} from '#server/utils/oauth'

interface UserInfoPayload {
  sub: string;
  nickname: string;
  is_anonymous: boolean;
  created_at: string;
}

interface RefreshTokenPayload {
  access_token: string;
  expires_in?: number;
  refresh_token?: string;
}

interface NormalizedUserPayload {
  sub: string;
  nickname: string;
  isAnonymous: boolean;
  createdAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function normalizeUserPayload(payload: UserInfoPayload): NormalizedUserPayload {
  return {
    sub: payload.sub,
    nickname: payload.nickname,
    isAnonymous: payload.is_anonymous,
    createdAt: payload.created_at,
  }
}

function parseUserInfoPayload(value: unknown): UserInfoPayload | null {
  if (!isRecord(value)) {
    return null
  }

  const {
    sub,
    nickname,
    is_anonymous: isAnonymous,
    created_at: createdAt,
  } = value

  if (
    typeof sub !== 'string'
    || typeof nickname !== 'string'
    || typeof isAnonymous !== 'boolean'
    || typeof createdAt !== 'string'
  ) {
    return null
  }

  return {
    sub,
    nickname,
    is_anonymous: isAnonymous,
    created_at: createdAt,
  }
}

function parseRefreshTokenPayload(value: unknown): RefreshTokenPayload | null {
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

async function fetchUserInfo(passportBaseUrl: string, accessToken: string): Promise<Response> {
  const userInfoUrl = new URL('/oauth/userinfo', passportBaseUrl)

  return fetch(userInfoUrl.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const accessToken = getCookie(event, ACCESS_TOKEN_COOKIE)

  if (accessToken === undefined || accessToken === null || accessToken === '') {
    throw createError({
      statusCode: 401,
      statusMessage: 'Not authenticated',
    })
  }

  const userResponse = await fetchUserInfo(config.passportBaseUrl, accessToken)

  if (userResponse.ok) {
    const payloadData: unknown = await userResponse.json()
    const payload = parseUserInfoPayload(payloadData)

    if (payload === null) {
      throw createError({
        statusCode: 502,
        statusMessage: 'User info response has invalid shape',
      })
    }

    return normalizeUserPayload(payload)
  }

  if (userResponse.status !== 401) {
    throw createError({
      statusCode: 502,
      statusMessage: 'User info request failed',
    })
  }

  const refreshToken = getCookie(event, REFRESH_TOKEN_COOKIE)

  if (refreshToken === undefined || refreshToken === null || refreshToken === '') {
    clearTokenCookies(event)
    throw createError({
      statusCode: 401,
      statusMessage: 'Session expired',
    })
  }

  const tokenUrl = new URL('/oauth/token', config.passportBaseUrl)
  const refreshBody = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: config.passportClientId,
    client_secret: config.passportClientSecret,
  })

  const refreshResponse = await fetch(tokenUrl.toString(), {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: refreshBody.toString(),
  })

  if (!refreshResponse.ok) {
    clearTokenCookies(event)
    throw createError({
      statusCode: 401,
      statusMessage: 'Session expired',
    })
  }

  const refreshPayloadData: unknown = await refreshResponse.json()
  const refreshPayload = parseRefreshTokenPayload(refreshPayloadData)

  if (refreshPayload === null) {
    clearTokenCookies(event)
    throw createError({
      statusCode: 502,
      statusMessage: 'Refresh token response is missing access_token',
    })
  }

  setAccessTokenCookie(event, refreshPayload.access_token, refreshPayload.expires_in)

  if (typeof refreshPayload.refresh_token === 'string' && refreshPayload.refresh_token !== '') {
    setRefreshTokenCookie(event, refreshPayload.refresh_token)
  }

  const retryResponse = await fetchUserInfo(config.passportBaseUrl, refreshPayload.access_token)

  if (!retryResponse.ok) {
    clearTokenCookies(event)
    throw createError({
      statusCode: 401,
      statusMessage: 'Session expired',
    })
  }

  const retryPayloadData: unknown = await retryResponse.json()
  const retryPayload = parseUserInfoPayload(retryPayloadData)

  if (retryPayload === null) {
    clearTokenCookies(event)
    throw createError({
      statusCode: 502,
      statusMessage: 'User info response has invalid shape',
    })
  }

  return normalizeUserPayload(retryPayload)
})
