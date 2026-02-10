import { navigateTo } from '#app'

interface RedirectOptions {
  fallbackPath?: string;
}

function getQueryValue(value: unknown): string | null {
  if (typeof value === 'string' && value !== '') {
    return value
  }

  if (Array.isArray(value) && typeof value[0] === 'string' && value[0] !== '') {
    return value[0]
  }

  return null
}

function parseInternalRedirect(redirectValue: string): { path: string; params: URLSearchParams } | null {
  if (!redirectValue.startsWith('/') || redirectValue.startsWith('//')) {
    return null
  }

  const queryIndex = redirectValue.indexOf('?')
  const path = queryIndex === -1 ? redirectValue : redirectValue.slice(0, queryIndex)
  const rawQuery = queryIndex === -1 ? '' : redirectValue.slice(queryIndex + 1)

  if (path === '') {
    return null
  }

  return {
    path,
    params: new URLSearchParams(rawQuery),
  }
}

function getSafeRedirectTarget(routeQuery: Record<string, unknown>, options: RedirectOptions = {}): string {
  const fallbackPath = options.fallbackPath ?? '/dashboard'
  const { redirect, ...restQuery } = routeQuery
  const redirectValue = getQueryValue(redirect) ?? fallbackPath
  const redirectTarget = parseInternalRedirect(redirectValue)

  if (redirectTarget === null) {
    return fallbackPath
  }

  const { path, params } = redirectTarget

  for (const [key, value] of Object.entries(restQuery)) {
    const queryValue = getQueryValue(value)

    if (queryValue !== null && !params.has(key)) {
      params.set(key, queryValue)
    }
  }

  const queryString = params.toString()
  return queryString === '' ? path : `${path}?${queryString}`
}

function isApiRedirectTarget(target: string): boolean {
  return target.startsWith('/api/')
}

async function navigateToRedirectTarget(target: string): Promise<void> {
  if (import.meta.client && isApiRedirectTarget(target)) {
    globalThis.location.href = target
    return
  }

  await navigateTo(target)
}

export {
  getSafeRedirectTarget,
  isApiRedirectTarget,
  navigateToRedirectTarget,
}
