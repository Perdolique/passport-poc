import { describe, it, expect, vi } from 'vitest'
import { Hono } from 'hono'
import type { AppContext } from '../../types'
import { admin } from '../admin'
import { hashString } from '../../lib/crypto'

function createMockDb(overrides: Record<string, unknown> = {}) {
  const selectQueryBuilder = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue([]),
  }

  return {
    query: {
      sessions: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'session-1',
          userId: 'admin-user-1',
          expiresAt: new Date(Date.now() + 86_400_000),
          user: {
            id: 'admin-user-1',
            nickname: 'admin-raven-0001',
            role: 'admin',
            oauthAccounts: [],
          },
        }),
      },
      authProviders: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      oauthClients: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(undefined),
      },
      users: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(undefined),
      },
      oauthAccounts: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    },
    select: vi.fn().mockReturnValue(selectQueryBuilder),
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockResolvedValue(null),
    }),
    update: vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([]),
        }),
      }),
    }),
    delete: vi.fn().mockReturnValue({
      where: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([]),
      }),
    }),
    ...overrides,
  }
}

function createTestApp(mockDb: ReturnType<typeof createMockDb>) {
  const app = new Hono<AppContext>()

  app.use('*', async (context, next) => {
    context.set('dbHttp', mockDb as never)
    context.set('dbWs', mockDb as never)
    await next()
  })

  app.route('/admin', admin)

  return app
}

describe('GET /admin/users', () => {
  it('should return 401 when user is not authenticated', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users')
    const json = await res.json()

    expect(res.status).toBe(401)
    expect(json).toEqual({ error: 'Authentication required' })
  })

  it('should return 403 when user is not admin', async () => {
    const mockDb = createMockDb()
    mockDb.query.sessions.findFirst = vi.fn().mockResolvedValue({
      id: 'session-1',
      userId: 'user-1',
      expiresAt: new Date(Date.now() + 86_400_000),
      user: {
        id: 'user-1',
        nickname: 'mellow-yak-4488',
        role: 'user',
        oauthAccounts: [],
      },
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users', {
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(403)
    expect(json).toEqual({ error: 'Admin access required' })
  })

  it('should return latest users when query is not provided', async () => {
    const createdAt = new Date('2026-02-08T12:00:00.000Z')
    const selectQueryBuilder = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([
        {
          id: 'user-1',
          nickname: 'brisk-otter-4821',
          role: 'user',
          createdAt,
        },
      ]),
    }
    const mockDb = createMockDb({
      select: vi.fn().mockReturnValue(selectQueryBuilder),
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users', {
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({
      users: [
        {
          id: 'user-1',
          nickname: 'brisk-otter-4821',
          role: 'user',
          createdAt: createdAt.toISOString(),
        },
      ],
    })
  })

  it('should search users by nickname query', async () => {
    const createdAt = new Date('2026-02-08T12:30:00.000Z')
    const selectQueryBuilder = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([
        {
          id: 'user-2',
          nickname: 'brisk-otter-4821',
          role: 'user',
          createdAt,
        },
      ]),
    }
    const mockDb = createMockDb({
      select: vi.fn().mockReturnValue(selectQueryBuilder),
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users?q=OTTER', {
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })

    expect(res.status).toBe(200)
    expect(selectQueryBuilder.where).toHaveBeenCalledTimes(1)
  })

  it('should return 400 for invalid search query', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users?q=bad_query!', {
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(400)
    expect(json).toEqual({
      error: 'Invalid search query',
    })
  })
})

describe('GET /admin/users/:userId', () => {
  it('should return 401 when user is not authenticated', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users/user-1')
    const json = await res.json()

    expect(res.status).toBe(401)
    expect(json).toEqual({ error: 'Authentication required' })
  })

  it('should return 403 when user is not admin', async () => {
    const mockDb = createMockDb()
    mockDb.query.sessions.findFirst = vi.fn().mockResolvedValue({
      id: 'session-1',
      userId: 'user-1',
      expiresAt: new Date(Date.now() + 86_400_000),
      user: {
        id: 'user-1',
        nickname: 'steady-lynx-3319',
        role: 'user',
        oauthAccounts: [],
      },
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users/user-1', {
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(403)
    expect(json).toEqual({ error: 'Admin access required' })
  })

  it('should return 404 when user does not exist', async () => {
    const mockDb = createMockDb()
    mockDb.query.users.findFirst = vi.fn().mockResolvedValue(undefined)
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users/missing-user', {
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(404)
    expect(json).toEqual({
      error: 'User not found',
    })
  })

  it('should return user details with safe provider fields', async () => {
    const createdAt = new Date('2026-02-08T12:00:00.000Z')
    const linkedAt = new Date('2026-02-08T12:10:00.000Z')
    const mockDb = createMockDb()
    mockDb.query.users.findFirst = vi.fn().mockResolvedValue({
      id: 'user-1',
      nickname: 'brisk-otter-4821',
      role: 'user',
      createdAt,
    })
    mockDb.query.oauthAccounts.findMany = vi.fn().mockResolvedValue([
      {
        createdAt: linkedAt,
        accessToken: 'sensitive-token',
        refreshToken: 'sensitive-refresh-token',
        provider: {
          id: 'twitch',
          name: 'Twitch',
          type: 'oauth',
          config: { foo: 'bar' },
        },
      },
    ])
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users/user-1', {
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()
    const payload = json as {
      user: {
        id: string;
        nickname: string;
        role: string;
        createdAt: string;
        providers: Record<string, unknown>[];
      };
    }

    expect(res.status).toBe(200)
    expect(payload).toEqual({
      user: {
        id: 'user-1',
        nickname: 'brisk-otter-4821',
        role: 'user',
        createdAt: createdAt.toISOString(),
        providers: [
          {
            id: 'twitch',
            name: 'Twitch',
            type: 'oauth',
            linkedAt: linkedAt.toISOString(),
          },
        ],
      },
    })

    expect(payload.user.providers[0]).not.toHaveProperty('accessToken')
    expect(payload.user.providers[0]).not.toHaveProperty('refreshToken')
    expect(payload.user.providers[0]).not.toHaveProperty('config')
  })
})

describe('DELETE /admin/users/:userId', () => {
  it('should return 401 when user is not authenticated', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users/user-1', {
      method: 'DELETE',
    })
    const json = await res.json()

    expect(res.status).toBe(401)
    expect(json).toEqual({ error: 'Authentication required' })
  })

  it('should return 403 when user is not admin', async () => {
    const mockDb = createMockDb()
    mockDb.query.sessions.findFirst = vi.fn().mockResolvedValue({
      id: 'session-1',
      userId: 'user-1',
      expiresAt: new Date(Date.now() + 86_400_000),
      user: {
        id: 'user-1',
        nickname: 'steady-lynx-3319',
        role: 'user',
        oauthAccounts: [],
      },
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users/user-1', {
      method: 'DELETE',
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(403)
    expect(json).toEqual({ error: 'Admin access required' })
  })

  it('should return 400 for invalid user ID', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users/bad_user!', {
      method: 'DELETE',
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(400)
    expect(json).toEqual({
      error: 'Invalid user ID',
    })
  })

  it('should return 404 when user does not exist', async () => {
    const mockDb = createMockDb()
    mockDb.query.users.findFirst = vi.fn().mockResolvedValue(undefined)
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users/missing-user', {
      method: 'DELETE',
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(404)
    expect(json).toEqual({
      error: 'User not found',
    })
  })

  it('should return 409 when deleting admin user', async () => {
    const mockDb = createMockDb()
    mockDb.query.users.findFirst = vi.fn().mockResolvedValue({
      id: 'admin-user-1',
      role: 'admin',
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users/admin-user-1', {
      method: 'DELETE',
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(409)
    expect(json).toEqual({
      error: 'Admin users cannot be deleted',
    })
  })

  it('should return 404 when user is removed before delete query', async () => {
    const returningSpy = vi.fn().mockResolvedValue([])
    const whereSpy = vi.fn().mockReturnValue({
      returning: returningSpy,
    })
    const deleteSpy = vi.fn().mockReturnValue({
      where: whereSpy,
    })
    const mockDb = createMockDb({
      delete: deleteSpy,
    })
    mockDb.query.users.findFirst = vi.fn().mockResolvedValue({
      id: 'user-1',
      role: 'user',
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users/user-1', {
      method: 'DELETE',
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(404)
    expect(json).toEqual({
      error: 'User not found',
    })
    expect(deleteSpy).toHaveBeenCalledTimes(1)
    expect(whereSpy).toHaveBeenCalledTimes(1)
    expect(returningSpy).toHaveBeenCalledTimes(1)
  })

  it('should delete existing non-admin user', async () => {
    const returningSpy = vi.fn().mockResolvedValue([{ id: 'user-to-delete' }])
    const whereSpy = vi.fn().mockReturnValue({
      returning: returningSpy,
    })
    const deleteSpy = vi.fn().mockReturnValue({
      where: whereSpy,
    })
    const mockDb = createMockDb({
      delete: deleteSpy,
    })
    mockDb.query.users.findFirst = vi.fn().mockResolvedValue({
      id: 'user-to-delete',
      role: 'user',
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/users/user-to-delete', {
      method: 'DELETE',
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({
      success: true,
      userId: 'user-to-delete',
    })
    expect(deleteSpy).toHaveBeenCalledTimes(1)
    expect(whereSpy).toHaveBeenCalledTimes(1)
    expect(returningSpy).toHaveBeenCalledTimes(1)
  })
})

describe('GET /admin/oauth-clients', () => {
  it('should return 401 when user is not authenticated', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients')
    const json = await res.json()

    expect(res.status).toBe(401)
    expect(json).toEqual({ error: 'Authentication required' })
  })

  it('should return 403 when user is not admin', async () => {
    const mockDb = createMockDb()
    mockDb.query.sessions.findFirst = vi.fn().mockResolvedValue({
      id: 'session-1',
      userId: 'user-1',
      expiresAt: new Date(Date.now() + 86_400_000),
      user: {
        id: 'user-1',
        role: 'user',
        oauthAccounts: [],
      },
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients', {
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(403)
    expect(json).toEqual({ error: 'Admin access required' })
  })

  it('should return OAuth clients for admin user', async () => {
    const createdAt = new Date('2026-02-08T10:00:00.000Z')
    const updatedAt = new Date('2026-02-08T11:00:00.000Z')
    const mockDb = createMockDb()
    mockDb.query.oauthClients.findMany = vi.fn().mockResolvedValue([
      {
        clientId: 'consumer-local',
        name: 'Consumer Local',
        redirectUris: '["http://localhost:1488/api/auth/callback"]',
        createdAt,
        updatedAt,
      },
    ])
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients', {
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({
      clients: [
        {
          id: 'consumer-local',
          name: 'Consumer Local',
          redirectUris: ['http://localhost:1488/api/auth/callback'],
          createdAt: createdAt.toISOString(),
          updatedAt: updatedAt.toISOString(),
        },
      ],
    })
  })
})

describe('POST /admin/oauth-clients', () => {
  it('should create OAuth client with hashed secret', async () => {
    const createdAt = new Date('2026-02-15T12:00:00.000Z')
    const updatedAt = new Date('2026-02-15T12:00:00.000Z')
    const returningSpy = vi.fn().mockResolvedValue([{
      clientId: '550e8400-e29b-41d4-a716-446655440000',
      createdAt,
      updatedAt,
    }])
    const valuesSpy = vi.fn().mockReturnValue({
      returning: returningSpy,
    })
    const mockDb = createMockDb({
      insert: vi.fn().mockReturnValue({
        values: valuesSpy,
      }),
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients', {
      method: 'POST',
      headers: {
        Cookie: 'session_token=valid-session-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Test App Local',
        redirectUris: ['http://localhost:1488/api/auth/callback'],
      }),
    })
    const json = await res.json()

    expect(res.status).toBe(201)
    expect(json).toHaveProperty('client.id', '550e8400-e29b-41d4-a716-446655440000')
    expect(json).toHaveProperty('client.name', 'Test App Local')
    expect(json).toHaveProperty('client.redirectUris')
    expect(json).toHaveProperty('client.createdAt', createdAt.toISOString())
    expect(json).toHaveProperty('client.updatedAt', updatedAt.toISOString())
    expect(json).toHaveProperty('clientSecret')
    expect(valuesSpy).toHaveBeenCalledTimes(1)
    expect(returningSpy).toHaveBeenCalledTimes(1)

    if (
      typeof json !== 'object' ||
      json === null ||
      !('clientSecret' in json) ||
      typeof json.clientSecret !== 'string'
    ) {
      throw new Error('Invalid create-client response payload')
    }

    const insertPayload = (valuesSpy.mock.calls[0] ?? [])[0] as {
      name: string;
      clientSecretHash: string;
      redirectUris: string;
      createdAt: Date;
      updatedAt: Date;
    }

    expect(insertPayload.name).toBe('Test App Local')
    expect(insertPayload.clientSecretHash).toBe(await hashString(json.clientSecret))
    expect(insertPayload.redirectUris).toBe('["http://localhost:1488/api/auth/callback"]')
    expect(insertPayload.createdAt).toBeInstanceOf(Date)
    expect(insertPayload.updatedAt).toBeInstanceOf(Date)
    const hasClientIdInInsertPayload = 'clientId' in insertPayload
    expect(hasClientIdInInsertPayload).toBeFalsy()
  })

  it('should return 400 for invalid redirect URI', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients', {
      method: 'POST',
      headers: {
        Cookie: 'session_token=valid-session-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Bad Client',
        redirectUris: ['ftp://example.com/callback'],
      }),
    })
    const json = await res.json()

    expect(res.status).toBe(400)
    expect(json).toEqual({
      error: 'Invalid request body: redirectUris must contain valid http/https URLs',
    })
  })

  it('should return 400 for duplicated redirect URIs', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients', {
      method: 'POST',
      headers: {
        Cookie: 'session_token=valid-session-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Duplicate Client',
        redirectUris: [
          'http://localhost:1488/api/auth/callback',
          'http://localhost:1488/api/auth/callback',
        ],
      }),
    })
    const json = await res.json()

    expect(res.status).toBe(400)
    expect(json).toEqual({
      error: 'Invalid request body: redirectUris must be unique',
    })
  })

  it('should return 400 when id is provided manually', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients', {
      method: 'POST',
      headers: {
        Cookie: 'session_token=valid-session-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        id: 'test-app-local',
        name: 'Test App Local',
        redirectUris: ['http://localhost:1488/api/auth/callback'],
      }),
    })
    const json = await res.json()

    expect(res.status).toBe(400)
    expect(json).toEqual({
      error: 'id is generated by Passport and cannot be provided manually',
    })
  })

  it('should return 400 when clientSecret is provided manually', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients', {
      method: 'POST',
      headers: {
        Cookie: 'session_token=valid-session-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Manual Secret Client',
        clientSecret: 'should-not-be-allowed',
        redirectUris: ['http://localhost:1488/api/auth/callback'],
      }),
    })
    const json = await res.json()

    expect(res.status).toBe(400)
    expect(json).toEqual({
      error: 'clientSecret is generated by Passport and cannot be provided manually',
    })
  })
})

describe('POST /admin/oauth-clients/:id/rotate-secret', () => {
  it('should return 404 when client does not exist', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients/missing-client/rotate-secret', {
      method: 'POST',
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(404)
    expect(json).toEqual({
      error: 'Client not found',
    })
  })

  it('should rotate secret and return plaintext secret once', async () => {
    const returningSpy = vi.fn().mockResolvedValue([{ clientId: 'test-app-local' }])
    const whereSpy = vi.fn().mockReturnValue({
      returning: returningSpy,
    })
    const setSpy = vi.fn().mockReturnValue({
      where: whereSpy,
    })
    const updateSpy = vi.fn().mockReturnValue({
      set: setSpy,
    })
    const mockDb = createMockDb({
      update: updateSpy,
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients/test-app-local/rotate-secret', {
      method: 'POST',
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toHaveProperty('clientId', 'test-app-local')
    expect(json).toHaveProperty('clientSecret')
    expect(json).toHaveProperty('updatedAt')

    if (
      typeof json !== 'object' ||
      json === null ||
      !('clientSecret' in json) ||
      !('updatedAt' in json) ||
      typeof json.clientSecret !== 'string' ||
      typeof json.updatedAt !== 'string'
    ) {
      throw new Error('Invalid rotate-secret response payload')
    }

    expect(json.clientSecret.length).toBe(64)

    const updatePayload = (setSpy.mock.calls[0] ?? [])[0] as {
      clientSecretHash: string;
      updatedAt: Date;
    }

    expect(updatePayload.clientSecretHash).toBe(await hashString(json.clientSecret))
    expect(updatePayload.updatedAt).toBeInstanceOf(Date)
  })
})

describe('DELETE /admin/oauth-clients/:id', () => {
  it('should delete existing client', async () => {
    const returningSpy = vi.fn().mockResolvedValue([{ clientId: 'client-to-delete' }])
    const whereSpy = vi.fn().mockReturnValue({
      returning: returningSpy,
    })
    const deleteSpy = vi.fn().mockReturnValue({
      where: whereSpy,
    })
    const mockDb = createMockDb({
      delete: deleteSpy,
    })
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients/client-to-delete', {
      method: 'DELETE',
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({
      success: true,
      clientId: 'client-to-delete',
    })
    expect(deleteSpy).toHaveBeenCalledTimes(1)
    expect(whereSpy).toHaveBeenCalledTimes(1)
    expect(returningSpy).toHaveBeenCalledTimes(1)
  })

  it('should return 404 when deleting missing client', async () => {
    const mockDb = createMockDb()
    const app = createTestApp(mockDb)

    const res = await app.request('/admin/oauth-clients/missing-client', {
      method: 'DELETE',
      headers: {
        Cookie: 'session_token=valid-session-token',
      },
    })
    const json = await res.json()

    expect(res.status).toBe(404)
    expect(json).toEqual({
      error: 'Client not found',
    })
  })
})
