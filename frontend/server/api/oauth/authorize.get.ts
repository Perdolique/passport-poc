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

export default defineEventHandler(async (event: H3Event) => {
  const config = useRuntimeConfig(event)
  const query = getQuery(event)
  const targetUrl = new URL('/oauth/authorize', config.authServiceUrl)

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      targetUrl.searchParams.set(key, typeof value === 'string' ? value : JSON.stringify(value))
    }
  }

  const headers: HeadersInit = {}
  const cookie = getHeader(event, 'cookie')
  const accept = getHeader(event, 'accept')

  if (cookie !== null && cookie !== undefined && cookie !== '') {
    headers.cookie = cookie
  }

  if (accept !== null && accept !== undefined && accept !== '') {
    headers.accept = accept
  }

  const response = await fetch(targetUrl.toString(), {
    method: 'GET',
    headers,
    redirect: 'manual',
  })

  const setCookie = response.headers.getSetCookie()
  if (setCookie.length > 0) {
    for (const cookie of setCookie) {
      appendResponseHeader(event, 'set-cookie', cookie)
    }
  }

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get('location')

    if (location !== null && location !== '') {
      return sendRedirect(event, location, response.status)
    }
  }

  setResponseStatus(event, response.status)

  const contentType = response.headers.get('content-type')
  const isJson = contentType?.includes('application/json')

  if (isJson === true) {
    return response.json() as unknown
  }

  return response.text()
})
