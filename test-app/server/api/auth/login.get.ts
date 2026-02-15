import { defineEventHandler, getQuery, sendRedirect } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import {
  clearReturnToCookie,
  createCodeChallenge,
  createCodeVerifier,
  createState,
  setReturnToCookie,
  setOAuthStateCookies,
} from '#server/utils/oauth'

function getQueryValue(value: unknown): string | null {
  if (typeof value === 'string' && value !== '') {
    return value
  }

  if (Array.isArray(value) && typeof value[0] === 'string' && value[0] !== '') {
    return value[0]
  }

  return null
}

function parseReturnToPath(value: string | null): string | null {
  if (value === null) {
    return null
  }

  const hashIndex = value.indexOf('#')
  const withoutHash = hashIndex === -1 ? value : value.slice(0, hashIndex)

  if (!withoutHash.startsWith('/') || withoutHash.startsWith('//')) {
    return null
  }

  const queryIndex = withoutHash.indexOf('?')
  const path = queryIndex === -1 ? withoutHash : withoutHash.slice(0, queryIndex)

  if (path === '') {
    return null
  }

  return withoutHash
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const query = getQuery(event)
  const returnToPath = parseReturnToPath(getQueryValue(query.return_to))

  const state = createState()
  const codeVerifier = createCodeVerifier()
  const codeChallenge = await createCodeChallenge(codeVerifier)

  if (returnToPath === null) {
    clearReturnToCookie(event)
  } else {
    setReturnToCookie(event, returnToPath)
  }

  setOAuthStateCookies(event, state, codeVerifier)

  const authorizeUrl = new URL('/oauth/authorize', config.passportBaseUrl)
  authorizeUrl.searchParams.set('response_type', 'code')
  authorizeUrl.searchParams.set('client_id', config.passportClientId)
  authorizeUrl.searchParams.set('redirect_uri', config.passportRedirectUri)
  authorizeUrl.searchParams.set('state', state)
  authorizeUrl.searchParams.set('code_challenge', codeChallenge)
  authorizeUrl.searchParams.set('code_challenge_method', 'S256')

  return sendRedirect(event, authorizeUrl.toString(), 302)
})
