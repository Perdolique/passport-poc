import { describe, it, expect } from 'vitest'
import { Hono } from 'hono'
import { requireTrustedOrigin } from '../csrf'
import type { AppContext } from '../../types'

function createTestApp() {
  const app = new Hono<AppContext>()

  app.use('*', async (context, next) => {
    context.env = {
      FRONTEND_URL: 'http://localhost:1487',
      CORS_ALLOWED_ORIGINS: 'https://passport.example.com',
    } as never

    await next()
  })

  app.use(requireTrustedOrigin())

  app.get('/state', (context) => context.json({ ok: true }))
  app.post('/state', (context) => context.json({ ok: true }))

  return app
}

describe('requireTrustedOrigin middleware', () => {
  it('should block cross-origin cookie-authenticated POST requests', async () => {
    const app = createTestApp()

    const res = await app.request('/state', {
      method: 'POST',
      headers: {
        Cookie: '__Host-session_token=valid-session',
        Origin: 'https://evil.example.com',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(403)
    expect(json).toEqual({
      error: 'forbidden',
      description: 'Cross-origin cookie request blocked',
    })
  })

  it('should allow same-origin cookie-authenticated POST requests', async () => {
    const app = createTestApp()

    const res = await app.request('/state', {
      method: 'POST',
      headers: {
        Cookie: '__Host-session_token=valid-session',
        Origin: 'http://localhost:1487',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({ ok: true })
  })

  it('should allow cookie-authenticated POST when Referer origin is trusted', async () => {
    const app = createTestApp()

    const res = await app.request('/state', {
      method: 'POST',
      headers: {
        Cookie: '__Host-session_token=valid-session',
        Referer: 'http://localhost:1487/settings/security',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({ ok: true })
  })

  it('should block cookie-authenticated POST when Origin and Referer are missing', async () => {
    const app = createTestApp()

    const res = await app.request('/state', {
      method: 'POST',
      headers: {
        Cookie: '__Host-session_token=valid-session',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(403)
    expect(json).toEqual({
      error: 'forbidden',
      description: 'Missing origin for cookie-authenticated request',
    })
  })

  it('should allow cross-origin POST without session cookie', async () => {
    const app = createTestApp()

    const res = await app.request('/state', {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example.com',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({ ok: true })
  })

  it('should ignore origin check for safe HTTP methods', async () => {
    const app = createTestApp()

    const res = await app.request('/state', {
      method: 'GET',
      headers: {
        Cookie: '__Host-session_token=valid-session',
        Origin: 'https://evil.example.com',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({ ok: true })
  })
})
