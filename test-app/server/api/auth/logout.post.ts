import { defineEventHandler, getCookie, getHeader } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import {
  ACCESS_TOKEN_COOKIE,
  clearOAuthStateCookies,
  clearSessionCookie,
  clearTokenCookies,
} from '#server/utils/oauth'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const accessToken = getCookie(event, ACCESS_TOKEN_COOKIE)
  const cookieHeader = getHeader(event, 'cookie')
  const originHeader = getHeader(event, 'origin')
  const refererHeader = getHeader(event, 'referer')
  const headers: Record<string, string> = {}

  if (cookieHeader !== undefined && cookieHeader !== '') {
    headers.cookie = cookieHeader
  }

  if (originHeader !== undefined && originHeader !== '') {
    headers.origin = originHeader
  }

  if (refererHeader !== undefined && refererHeader !== '') {
    headers.referer = refererHeader
  }

  if (accessToken !== undefined && accessToken !== '') {
    const revokeUrl = new URL('/oauth/revoke', config.passportBaseUrl)
    const revokeBody = new URLSearchParams({
      token: accessToken,
      token_type_hint: 'access_token',
      client_id: config.passportClientId,
      client_secret: config.passportClientSecret,
    })

    try {
      await fetch(revokeUrl.toString(), {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: revokeBody.toString(),
      })
    } catch {
      // Ignore revoke failures and continue logout cleanup.
    }
  }

  const logoutUrl = new URL('/auth/logout', config.passportBaseUrl)

  try {
    await fetch(logoutUrl.toString(), {
      method: 'POST',
      headers,
      redirect: 'manual',
    })
  } catch {
    // Ignore backend logout failures and continue cookie cleanup.
  }

  clearOAuthStateCookies(event)
  clearTokenCookies(event)
  clearSessionCookie(event)

  return { success: true }
})
