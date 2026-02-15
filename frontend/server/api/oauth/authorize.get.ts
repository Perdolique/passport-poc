import {
  type H3Event,
  appendResponseHeader,
  defineEventHandler,
  getHeader,
  getQuery,
  sendRedirect,
  setResponseStatus,
} from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'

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

function forwardSetCookieHeaders(event: H3Event, response: Response): void {
  const setCookie = response.headers.getSetCookie()

  for (const cookie of setCookie) {
    appendResponseHeader(event, 'set-cookie', cookie)
  }
}

function getRedirectLocation(response: Response): string | null {
  const isRedirectResponse = response.status >= 300 && response.status < 400

  if (!isRedirectResponse) {
    return null
  }

  const location = response.headers.get('location')
  const hasLocation = location !== null && location !== ''

  if (!hasLocation) {
    return null
  }

  return location
}

async function readForwardedResponseBody(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type')
  const isJson = contentType?.includes('application/json')

  if (isJson === true) {
    return response.json() as unknown
  }

  return response.text()
}

export default defineEventHandler(async (event: H3Event) => {
  const config = useRuntimeConfig(event)
  const query = getQuery(event)
  const normalizedQuery = query as Record<string, unknown>
  const targetUrl = new URL('/oauth/authorize', config.authServiceUrl)

  forwardQueryParams(targetUrl, normalizedQuery)

  const headers: Record<string, string> = {}
  setHeaderIfPresent(event, headers, 'cookie')
  setHeaderIfPresent(event, headers, 'accept')
  setHeaderIfPresent(event, headers, 'origin')
  setHeaderIfPresent(event, headers, 'referer')

  const response = await fetch(targetUrl.toString(), {
    method: 'GET',
    headers,
    redirect: 'manual',
  })

  forwardSetCookieHeaders(event, response)

  const redirectLocation = getRedirectLocation(response)

  if (redirectLocation !== null) {
    return sendRedirect(event, redirectLocation, response.status)
  }

  setResponseStatus(event, response.status)

  return readForwardedResponseBody(response)
})
