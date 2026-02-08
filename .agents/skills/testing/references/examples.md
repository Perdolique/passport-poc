# Test Examples

Examples below mirror current backend test patterns.

## Route Test App With Mocked DB

```typescript
import { describe, it, expect, vi } from 'vitest'
import { Hono } from 'hono'
import { oauth } from '../oauth'
import type { AppContext } from '../../types'

function createMockDb(overrides: Record<string, unknown> = {}) {
  return {
    query: {
      oauthClients: { findFirst: vi.fn().mockResolvedValue(null) },
      sessions: { findFirst: vi.fn().mockResolvedValue(null) },
    },
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockResolvedValue(null),
    }),
    ...overrides,
  }
}

function createTestApp(mockDb: ReturnType<typeof createMockDb>) {
  const app = new Hono<AppContext>()
  app.use('*', async (context, next) => {
    context.set('db', mockDb as never)
    await next()
  })
  app.route('/oauth', oauth)
  return app
}
```

## Content Negotiation Branching

```typescript
it('returns JSON error for API clients', async () => {
  const mockDb = createMockDb({
    query: {
      oauthClients: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'test-client',
          redirectUris: '["https://example.com"]',
        }),
      },
      sessions: { findFirst: vi.fn().mockResolvedValue(null) },
    },
  })
  const app = createTestApp(mockDb)

  const res = await app.request(
    '/oauth/authorize?response_type=code&client_id=test-client&redirect_uri=https://example.com',
    { headers: { Accept: 'application/json' } },
  )
  const json = await res.json()

  expect(res.status).toBe(401)
  expect(json).toHaveProperty('error', 'login_required')
})
```

## Secret Redaction In Admin Responses

```typescript
import { it, expect, vi } from 'vitest'
import { Hono } from 'hono'
import { admin } from '../admin'
import type { AppContext } from '../../types'

function createAdminMockDb() {
  return {
    query: {
      sessions: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'session-1',
          userId: 'admin-user-1',
          expiresAt: new Date(Date.now() + 86_400_000),
          user: {
            id: 'admin-user-1',
            role: 'admin',
            nickname: 'admin-raven-0001',
            oauthAccounts: [],
          },
        }),
      },
      users: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'user-1',
          role: 'user',
          nickname: 'calm-otter-1122',
          oauthAccounts: [
            {
              providerId: 'twitch',
              providerUserId: 'twitch-user-1',
              accessToken: 'secret-access-token',
              refreshToken: 'secret-refresh-token',
              config: '{"scope":"user:read:email"}',
            },
          ],
        }),
      },
    },
  }
}

it('does not expose provider tokens in user payload', async () => {
  const mockDb = createAdminMockDb()
  const app = new Hono<AppContext>()
  app.use('*', async (context, next) => {
    context.set('db', mockDb as never)
    await next()
  })
  app.route('/admin', admin)

  const res = await app.request('/admin/users/user-1', {
    headers: { Cookie: 'session_token=valid-session-token' },
  })
  const json = await res.json()

  expect(res.status).toBe(200)
  const payload = json as {
    user: { providers: Array<Record<string, unknown>> }
  }
  expect(payload.user.providers[0]).not.toHaveProperty('accessToken')
  expect(payload.user.providers[0]).not.toHaveProperty('refreshToken')
  expect(payload.user.providers[0]).not.toHaveProperty('config')
})
```

## Nickname Format And Collision Retry

```typescript
import { describe, it, expect, vi } from 'vitest'
import { insertUserWithGeneratedNickname } from '../nickname'

describe('nickname insertion with retries', () => {
  it('retries after unique constraint collision', async () => {
    const valuesSpy = vi
      .fn()
      .mockRejectedValueOnce(new Error('UNIQUE constraint failed: users.nickname'))
      .mockResolvedValueOnce(null)

    const db = {
      insert: vi.fn().mockReturnValue({ values: valuesSpy }),
    } as never

    const nickname = await insertUserWithGeneratedNickname(db, 'user-1')
    expect(nickname).toMatch(/^[a-z]+-[a-z]+-\d{4}$/)
    expect(valuesSpy).toHaveBeenCalledTimes(2)
  })
})
```
