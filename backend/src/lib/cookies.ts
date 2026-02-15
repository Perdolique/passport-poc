import { setCookie, getCookie, deleteCookie } from 'hono/cookie'
import type { Context } from 'hono'
import type { AppContext } from '../types'
import { SESSION_DURATION_DAYS } from './session'

// Cookie names
const SESSION_COOKIE = '__Host-session_token'
const LEGACY_SESSION_COOKIE = 'session_token'
const OAUTH_STATE_COOKIE = '__Host-oauth_state'
const LEGACY_OAUTH_STATE_COOKIE = 'oauth_state'
const OAUTH_VERIFIER_COOKIE = '__Host-oauth_verifier'
const LEGACY_OAUTH_VERIFIER_COOKIE = 'oauth_verifier'
const OAUTH_LINK_MODE_COOKIE = '__Host-oauth_link_mode'
const LEGACY_OAUTH_LINK_MODE_COOKIE = 'oauth_link_mode'
const OAUTH_REDIRECT_COOKIE = '__Host-oauth_redirect'
const LEGACY_OAUTH_REDIRECT_COOKIE = 'oauth_redirect'

// OAuth cookies expire in 10 minutes
const OAUTH_COOKIE_MAX_AGE = 600
const LEGACY_DELETE_COOKIE_OPTIONS = {
  path: '/',
}
const HOST_DELETE_COOKIE_OPTIONS = {
  path: '/',
  secure: true,
  sameSite: 'Lax' as const,
}

interface OAuthCookies {
  state: string | undefined;
  verifier: string | undefined;
  linkMode: boolean;
  redirect: string | undefined;
}

function getCookieWithLegacy(
  context: Context<AppContext>,
  primaryName: string,
  legacyName: string
): string | undefined {
  const primaryValue = getCookie(context, primaryName)

  if (primaryValue !== undefined && primaryValue !== null && primaryValue !== '') {
    return primaryValue
  }

  return getCookie(context, legacyName)
}

/**
 * Set session cookie with standard options
 * @param context - Hono context
 * @param sessionToken - Session token to store
 */
function setSessionCookie(context: Context<AppContext>, sessionToken: string): void {
  setCookie(context, SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_DURATION_DAYS * 24 * 60 * 60,
  })
}

/**
 * Set OAuth state cookies (state, verifier, optional link mode and redirect)
 * @param context - Hono context
 * @param options - Object containing state, verifier, and optional link mode and redirect URL
 */
function setOAuthStateCookies(
  context: Context<AppContext>,
  options: {
    state: string;
    verifier: string;
    linkMode?: boolean;
    redirect?: string;
  },
): void {
  const cookieOpts = {
    httpOnly: true,
    secure: true,
    sameSite: 'Lax' as const,
    path: '/',
    maxAge: OAUTH_COOKIE_MAX_AGE,
  }

  setCookie(context, OAUTH_STATE_COOKIE, options.state, cookieOpts)
  setCookie(context, OAUTH_VERIFIER_COOKIE, options.verifier, cookieOpts)

  if (options?.linkMode === true) {
    setCookie(context, OAUTH_LINK_MODE_COOKIE, 'true', cookieOpts)
  }

  if (options?.redirect !== undefined && options.redirect !== null && options.redirect !== '') {
    setCookie(context, OAUTH_REDIRECT_COOKIE, options.redirect, cookieOpts)
  }
}

/**
 * Get OAuth state cookies
 * @param context - Hono context
 * @returns Object with OAuth state values
 */
function getOAuthStateCookies(context: Context<AppContext>): OAuthCookies {
  const state = getCookieWithLegacy(context, OAUTH_STATE_COOKIE, LEGACY_OAUTH_STATE_COOKIE)
  const verifier = getCookieWithLegacy(context, OAUTH_VERIFIER_COOKIE, LEGACY_OAUTH_VERIFIER_COOKIE)
  const linkModeValue = getCookieWithLegacy(context, OAUTH_LINK_MODE_COOKIE, LEGACY_OAUTH_LINK_MODE_COOKIE)
  const redirect = getCookieWithLegacy(context, OAUTH_REDIRECT_COOKIE, LEGACY_OAUTH_REDIRECT_COOKIE)

  return {
    state,
    verifier,
    linkMode: linkModeValue === 'true',
    redirect,
  }
}

/**
 * Clear all OAuth state cookies
 * @param context - Hono context
 */
function clearOAuthStateCookies(context: Context<AppContext>): void {
  deleteCookie(context, OAUTH_STATE_COOKIE, HOST_DELETE_COOKIE_OPTIONS)
  deleteCookie(context, LEGACY_OAUTH_STATE_COOKIE, LEGACY_DELETE_COOKIE_OPTIONS)
  deleteCookie(context, OAUTH_VERIFIER_COOKIE, HOST_DELETE_COOKIE_OPTIONS)
  deleteCookie(context, LEGACY_OAUTH_VERIFIER_COOKIE, LEGACY_DELETE_COOKIE_OPTIONS)
  deleteCookie(context, OAUTH_LINK_MODE_COOKIE, HOST_DELETE_COOKIE_OPTIONS)
  deleteCookie(context, LEGACY_OAUTH_LINK_MODE_COOKIE, LEGACY_DELETE_COOKIE_OPTIONS)
  deleteCookie(context, OAUTH_REDIRECT_COOKIE, HOST_DELETE_COOKIE_OPTIONS)
  deleteCookie(context, LEGACY_OAUTH_REDIRECT_COOKIE, LEGACY_DELETE_COOKIE_OPTIONS)
}

/**
 * Get session token from cookie or Authorization header
 * @param context - Hono context
 * @returns Session token or null if not found
 */
function getSessionToken(context: Context<AppContext>): string | null {
  let sessionToken = getCookieWithLegacy(context, SESSION_COOKIE, LEGACY_SESSION_COOKIE)

  if (sessionToken === undefined || sessionToken === null) {
    const authHeader = context.req.header('Authorization')
    const isBearer = authHeader?.startsWith('Bearer ')
    if (isBearer === true && authHeader !== undefined) {
      sessionToken = authHeader.slice(7)
    }
  }

  return sessionToken ?? null
}

/**
 * Check if request contains a session cookie (host or legacy)
 */
function hasSessionCookie(context: Context<AppContext>): boolean {
  const token = getCookieWithLegacy(context, SESSION_COOKIE, LEGACY_SESSION_COOKIE)

  return token !== undefined && token !== null && token !== ''
}

/**
 * Clear session cookie
 * @param context - Hono context
 */
function clearSessionCookie(context: Context<AppContext>): void {
  deleteCookie(context, SESSION_COOKIE, HOST_DELETE_COOKIE_OPTIONS)
  deleteCookie(context, LEGACY_SESSION_COOKIE, LEGACY_DELETE_COOKIE_OPTIONS)
}

export {
  SESSION_COOKIE,
  LEGACY_SESSION_COOKIE,
  setSessionCookie,
  setOAuthStateCookies,
  getOAuthStateCookies,
  clearOAuthStateCookies,
  getSessionToken,
  hasSessionCookie,
  clearSessionCookie,
}
