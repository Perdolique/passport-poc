import { type H3Event, deleteCookie, getCookie, setCookie } from 'h3'

const OAUTH_STATE_COOKIE = 'test_app_oauth_state'
const OAUTH_VERIFIER_COOKIE = 'test_app_oauth_verifier'
const ACCESS_TOKEN_COOKIE = 'test_app_access_token'
const REFRESH_TOKEN_COOKIE = 'test_app_refresh_token'
const RETURN_TO_COOKIE = 'test_app_return_to'
const SESSION_TOKEN_COOKIE = 'session_token'

const PKCE_COOKIE_MAX_AGE_SECONDS = 10 * 60
const ACCESS_TOKEN_DEFAULT_MAX_AGE_SECONDS = 60 * 60
const REFRESH_TOKEN_MAX_AGE_SECONDS = 30 * 24 * 60 * 60
const RETURN_TO_COOKIE_MAX_AGE_SECONDS = 10 * 60

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: true,
  path: '/',
}

function toBase64Url(bytes: Uint8Array): string {
  const binary = bytes.reduce((result, byte) => result + String.fromCodePoint(byte), '')
  const encoded = globalThis.btoa(binary)

  return encoded.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

function createRandomString(size: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(size))
  return toBase64Url(bytes)
}

function createState(): string {
  return createRandomString(32)
}

function createCodeVerifier(): string {
  return createRandomString(64)
}

async function createCodeChallenge(verifier: string): Promise<string> {
  const encodedVerifier = new TextEncoder().encode(verifier)
  const digest = await crypto.subtle.digest('SHA-256', encodedVerifier)
  return toBase64Url(new Uint8Array(digest))
}

function setOAuthStateCookies(event: H3Event, state: string, verifier: string): void {
  setCookie(event, OAUTH_STATE_COOKIE, state, {
    ...cookieOptions,
    maxAge: PKCE_COOKIE_MAX_AGE_SECONDS,
  })

  setCookie(event, OAUTH_VERIFIER_COOKIE, verifier, {
    ...cookieOptions,
    maxAge: PKCE_COOKIE_MAX_AGE_SECONDS,
  })
}

function clearOAuthStateCookies(event: H3Event): void {
  deleteCookie(event, OAUTH_STATE_COOKIE, { path: '/' })
  deleteCookie(event, OAUTH_VERIFIER_COOKIE, { path: '/' })
}

function setReturnToCookie(event: H3Event, value: string): void {
  setCookie(event, RETURN_TO_COOKIE, value, {
    ...cookieOptions,
    maxAge: RETURN_TO_COOKIE_MAX_AGE_SECONDS,
  })
}

function getReturnToCookie(event: H3Event): string | null {
  const value = getCookie(event, RETURN_TO_COOKIE)

  if (value === undefined || value === null || value === '') {
    return null
  }

  return value
}

function clearReturnToCookie(event: H3Event): void {
  deleteCookie(event, RETURN_TO_COOKIE, { path: '/' })
}

function setAccessTokenCookie(event: H3Event, token: string, maxAge = ACCESS_TOKEN_DEFAULT_MAX_AGE_SECONDS): void {
  setCookie(event, ACCESS_TOKEN_COOKIE, token, {
    ...cookieOptions,
    maxAge,
  })
}

function setRefreshTokenCookie(event: H3Event, token: string, maxAge = REFRESH_TOKEN_MAX_AGE_SECONDS): void {
  setCookie(event, REFRESH_TOKEN_COOKIE, token, {
    ...cookieOptions,
    maxAge,
  })
}

function clearTokenCookies(event: H3Event): void {
  deleteCookie(event, ACCESS_TOKEN_COOKIE, { path: '/' })
  deleteCookie(event, REFRESH_TOKEN_COOKIE, { path: '/' })
}

function clearSessionCookie(event: H3Event): void {
  deleteCookie(event, SESSION_TOKEN_COOKIE, { path: '/' })
}

export {
  ACCESS_TOKEN_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  REFRESH_TOKEN_COOKIE,
  RETURN_TO_COOKIE,
  clearOAuthStateCookies,
  clearReturnToCookie,
  clearSessionCookie,
  clearTokenCookies,
  createCodeChallenge,
  createCodeVerifier,
  createState,
  getReturnToCookie,
  setAccessTokenCookie,
  setOAuthStateCookies,
  setReturnToCookie,
  setRefreshTokenCookie,
}
