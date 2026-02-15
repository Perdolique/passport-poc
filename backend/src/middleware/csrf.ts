import type { MiddlewareHandler } from 'hono'
import type { AppContext } from '../types'
import { hasSessionCookie } from '../lib/cookies'
import { getAllowedOrigins, isOriginAllowed } from '../lib/origins'

const STATE_CHANGING_METHODS = new Set([
  'POST',
  'PATCH',
  'DELETE',
])

function getRefererOrigin(referer: string | undefined): string | null {
  if (referer === undefined || referer === null || referer === '') {
    return null
  }

  try {
    const url = new URL(referer)

    return url.origin
  } catch {
    return null
  }
}

function requireTrustedOrigin(): MiddlewareHandler<AppContext> {
  return async (context, next) => {
    const method = context.req.method.toUpperCase()
    const isStateChangingMethod = STATE_CHANGING_METHODS.has(method)

    if (!isStateChangingMethod) {
      await next()
      return
    }

    const hasCookieSession = hasSessionCookie(context)

    if (!hasCookieSession) {
      await next()
      return
    }

    const allowedOrigins = getAllowedOrigins(context.env)
    const originHeader = context.req.header('Origin')

    if (originHeader !== undefined && originHeader !== null && originHeader !== '') {
      const originAllowed = isOriginAllowed(allowedOrigins, originHeader)

      if (!originAllowed) {
        return context.json({ error: 'forbidden', description: 'Cross-origin cookie request blocked' }, 403)
      }

      await next()
      return
    }

    const refererHeader = context.req.header('Referer')
    const refererOrigin = getRefererOrigin(refererHeader)

    if (refererOrigin === null) {
      return context.json({ error: 'forbidden', description: 'Missing origin for cookie-authenticated request' }, 403)
    }

    const refererAllowed = isOriginAllowed(allowedOrigins, refererOrigin)

    if (!refererAllowed) {
      return context.json({ error: 'forbidden', description: 'Cross-origin cookie request blocked' }, 403)
    }

    await next()
  }
}

export { requireTrustedOrigin }
