import {
  type H3Event,
  appendResponseHeader,
  defineEventHandler,
  getHeader,
  getQuery,
  getRouterParam,
  readRawBody,
  setResponseStatus,
} from 'h3'

import { useRuntimeConfig } from 'nitropack/runtime'

function hasUnsafePathSegments(path: string | undefined): boolean {
  if (path === undefined || path === null || path === '') {
    return false
  }

  const segments = path.split('/')

  for (const segment of segments) {
    if (segment !== '') {
      let decodedSegment = ''

      try {
        decodedSegment = decodeURIComponent(segment)
      } catch {
        return true
      }

      if (decodedSegment === '.' || decodedSegment === '..') {
        return true
      }
    }
  }

  return false
}

function forwardQueryParams(targetUrl: URL, query: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      const normalizedValue = typeof value === 'string' ? value : JSON.stringify(value)

      targetUrl.searchParams.set(key, normalizedValue)
    }
  }
}

function setHeaderIfPresent(
  event: H3Event,
  headers: Record<string, string>,
  headerName: string,
): void {
  const headerValue = getHeader(event, headerName)
  const hasHeaderValue = headerValue !== null && headerValue !== undefined && headerValue !== ''

  if (!hasHeaderValue) {
    return
  }

  headers[headerName] = headerValue
}

async function getForwardedBody(event: H3Event, method: string): Promise<BodyInit | undefined> {
  const shouldReadBody = method !== 'GET' && method !== 'HEAD'

  if (!shouldReadBody) {
    return undefined
  }

  const rawBody = await readRawBody(event)

  return rawBody ?? undefined
}

function forwardSetCookieHeaders(event: H3Event, response: Response): void {
  const setCookie = response.headers.getSetCookie()

  for (const cookie of setCookie) {
    appendResponseHeader(event, 'set-cookie', cookie)
  }
}

async function readForwardedResponseBody(response: Response): Promise<unknown> {
  const contentTypeResponse = response.headers.get('content-type')
  const isJson = contentTypeResponse?.includes('application/json')

  if (isJson === true) {
    return response.json() as unknown
  }

  return response.text()
}

/**
 * Admin API proxy endpoints
 * Forwards requests to backend passport admin routes
 */
export default defineEventHandler(async (event: H3Event) => {
  const config = useRuntimeConfig(event)
  const path = getRouterParam(event, '_')
  const { method } = event
  const query = getQuery(event)
  const normalizedQuery = query as Record<string, unknown>

  if (hasUnsafePathSegments(path)) {
    setResponseStatus(event, 400)
    return { error: 'Invalid path' }
  }

  // Build target URL
  const targetUrl = new URL(`/admin/${path ?? ''}`, config.authServiceUrl)

  // Forward query params
  forwardQueryParams(targetUrl, normalizedQuery)

  // Build headers to forward
  const headers: Record<string, string> = {}
  setHeaderIfPresent(event, headers, 'cookie')
  setHeaderIfPresent(event, headers, 'content-type')
  setHeaderIfPresent(event, headers, 'origin')
  setHeaderIfPresent(event, headers, 'referer')

  const body = await getForwardedBody(event, method)

  // Make request to passport
  const response = await fetch(targetUrl.toString(), {
    method,
    headers,
    body,
  })

  // Forward Set-Cookie headers
  forwardSetCookieHeaders(event, response)

  // Set response status
  setResponseStatus(event, response.status)

  // Forward response body
  return readForwardedResponseBody(response)
})
