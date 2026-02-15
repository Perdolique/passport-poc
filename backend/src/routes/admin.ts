// oxlint-disable max-lines
import { Hono } from 'hono'
import { eq, desc, ilike } from 'drizzle-orm'
import * as v from 'valibot'
import type { AppContext } from '../types'
import { authProviders, oauthClients, users } from '../db/schema'
import { requireAuth, requireAdmin } from '../middleware/auth'
import { hashString, generateRandomString } from '../lib/crypto'
import {
  AuthProviderIdParamSchema,
  OAuthClientIdParamSchema,
  UpdateProviderBodySchema,
  CreateOAuthClientBodySchema,
  UserIdParamSchema,
  AdminUsersSearchQuerySchema,
} from '../lib/validation'

const admin = new Hono<AppContext>()
const RedirectUrisSchema = v.array(v.string())
const USERS_PAGE_SIZE = 10

function parseRedirectUris(rawValue: string): string[] {
  let parsedValue: unknown = null

  try {
    parsedValue = JSON.parse(rawValue)
  } catch {
    return []
  }

  const parsedResult = v.safeParse(RedirectUrisSchema, parsedValue)

  if (!parsedResult.success) {
    return []
  }

  return parsedResult.output
}

function isValidRedirectUri(uri: string): boolean {
  let parsedUrl: URL | undefined = undefined

  try {
    parsedUrl = new URL(uri)
  } catch {
    return false
  }

  return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:'
}

// Apply authentication and admin middleware to all admin routes
admin.use('*', requireAuth)
admin.use('*', requireAdmin)

/**
 * GET /admin/auth-providers
 * Get list of all authentication providers with their status
 */
admin.get('/auth-providers', async (context) => {
  const db = context.get('dbHttp')

  const providers = await db.query.authProviders.findMany({
    columns: {
      id: true,
      name: true,
      type: true,
      isActive: true,
    },
  })

  return context.json({ providers })
})

/**
 * PATCH /admin/auth-providers/:id
 * Toggle authentication provider active status
 */
admin.patch('/auth-providers/:id', async (context) => {
  const db = context.get('dbHttp')

  // Validate provider ID
  const providerIdResult = v.safeParse(AuthProviderIdParamSchema, context.req.param('id'))
  if (!providerIdResult.success) {
    return context.json({ error: 'Invalid provider ID' }, 400)
  }
  const providerId = providerIdResult.output

  // Get and validate request body
  const bodyResult = v.safeParse(UpdateProviderBodySchema, await context.req.json())
  if (!bodyResult.success) {
    return context.json({ error: 'Invalid request body: isActive must be a boolean' }, 400)
  }
  const { isActive } = bodyResult.output

  // Update provider status
  const result = await db
    .update(authProviders)
    .set({
      isActive,
      updatedAt: new Date(),
    })
    .where(eq(authProviders.id, providerId))
    .returning()

  if (result.length === 0) {
    return context.json({ error: 'Provider not found' }, 404)
  }

  return context.json({
    provider: {
      id: result[0].id,
      name: result[0].name,
      type: result[0].type,
      isActive: result[0].isActive,
    },
  })
})

/**
 * GET /admin/users
 * Search users by nickname or list latest users.
 */
admin.get('/users', async (context) => {
  const db = context.get('dbHttp')
  const rawQuery = context.req.query('q')
  const trimmedQuery = rawQuery?.trim() ?? ''
  let normalizedQuery: string | null = null

  if (trimmedQuery !== '') {
    const queryResult = v.safeParse(AdminUsersSearchQuerySchema, trimmedQuery)

    if (!queryResult.success) {
      return context.json({ error: 'Invalid search query' }, 400)
    }

    normalizedQuery = queryResult.output.toLowerCase()
  }

  let usersList: {
    id: string;
    nickname: string;
    role: 'user' | 'admin';
    createdAt: Date;
  }[] = []

  if (normalizedQuery === null) {
    usersList = await db
      .select({
        id: users.id,
        nickname: users.nickname,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(USERS_PAGE_SIZE)
  } else {
    usersList = await db
      .select({
        id: users.id,
        nickname: users.nickname,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(ilike(users.nickname, `%${normalizedQuery}%`))
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(USERS_PAGE_SIZE)
  }

  return context.json({
    users: usersList.map((user) => {
      return {
        id: user.id,
        nickname: user.nickname,
        role: user.role,
        createdAt: user.createdAt.toISOString(),
      }
    }),
  })
})

/**
 * GET /admin/users/:userId
 * Return user details and linked providers.
 */
admin.get('/users/:userId', async (context) => {
  const db = context.get('dbHttp')
  const userIdResult = v.safeParse(UserIdParamSchema, context.req.param('userId'))

  if (!userIdResult.success) {
    return context.json({ error: 'Invalid user ID' }, 400)
  }

  const userId = userIdResult.output
  const user = await db.query.users.findFirst({
    where: { id: userId },
    columns: {
      id: true,
      nickname: true,
      role: true,
      createdAt: true,
    },
  })

  if (user === undefined || user === null) {
    return context.json({ error: 'User not found' }, 404)
  }

  const oauthLinks = await db.query.oauthAccounts.findMany({
    where: { userId },
    columns: {
      createdAt: true,
    },
    with: {
      provider: {
        columns: {
          id: true,
          name: true,
          type: true,
        },
      },
    },
  })

  const providers = oauthLinks.flatMap((link) => {
    if (link.provider?.id === undefined) {
      return []
    }

    return [{
      id: link.provider.id,
      name: link.provider.name,
      type: link.provider.type,
      linkedAt: link.createdAt.toISOString(),
    }]
  })

  return context.json({
    user: {
      id: user.id,
      nickname: user.nickname,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
      providers,
    },
  })
})

/**
 * DELETE /admin/users/:userId
 * Delete existing non-admin user and cascade related records.
 */
admin.delete('/users/:userId', async (context) => {
  const db = context.get('dbHttp')
  const userIdResult = v.safeParse(UserIdParamSchema, context.req.param('userId'))

  if (!userIdResult.success) {
    return context.json({ error: 'Invalid user ID' }, 400)
  }

  const userId = userIdResult.output
  const existingUser = await db.query.users.findFirst({
    where: { id: userId },
    columns: {
      id: true,
      role: true,
    },
  })

  if (existingUser === undefined || existingUser === null) {
    return context.json({ error: 'User not found' }, 404)
  }

  if (existingUser.role === 'admin') {
    return context.json({ error: 'Admin users cannot be deleted' }, 409)
  }

  const deletedUser = await db
    .delete(users)
    .where(eq(users.id, userId))
    .returning({
      id: users.id,
    })

  if (deletedUser.length === 0) {
    return context.json({ error: 'User not found' }, 404)
  }

  return context.json({
    success: true,
    userId,
  })
})

/**
 * GET /admin/oauth-clients
 * List registered OAuth clients for third-party applications
 */
admin.get('/oauth-clients', async (context) => {
  const db = context.get('dbHttp')

  const clients = await db.query.oauthClients.findMany({
    columns: {
      clientId: true,
      name: true,
      redirectUris: true,
      createdAt: true,
      updatedAt: true,
    },
  })

  return context.json({
    clients: clients.map((client) => {
      return {
        id: client.clientId,
        name: client.name,
        redirectUris: parseRedirectUris(client.redirectUris),
        createdAt: client.createdAt.toISOString(),
        updatedAt: client.updatedAt.toISOString(),
      }
    }),
  })
})

/**
 * POST /admin/oauth-clients
 * Register new OAuth client for third-party application
 */
admin.post('/oauth-clients', async (context) => {
  const db = context.get('dbHttp')

  let requestBody: unknown = null

  try {
    requestBody = await context.req.json()
  } catch {
    return context.json({ error: 'Invalid JSON body' }, 400)
  }

  const bodyResult = v.safeParse(CreateOAuthClientBodySchema, requestBody)

  if (!bodyResult.success) {
    return context.json({
      error: 'Invalid request body: name and redirectUris are required',
    }, 400)
  }

  if (
    typeof requestBody === 'object' &&
    requestBody !== null &&
    'id' in requestBody
  ) {
    return context.json({
      error: 'id is generated by Passport and cannot be provided manually',
    }, 400)
  }

  if (
    typeof requestBody === 'object' &&
    requestBody !== null &&
    'clientSecret' in requestBody
  ) {
    return context.json({
      error: 'clientSecret is generated by Passport and cannot be provided manually',
    }, 400)
  }

  const { name, redirectUris } = bodyResult.output

  const hasOnlyValidRedirectUris = redirectUris.every((uri) => isValidRedirectUri(uri))

  if (!hasOnlyValidRedirectUris) {
    return context.json({
      error: 'Invalid request body: redirectUris must contain valid http/https URLs',
    }, 400)
  }

  const hasUniqueRedirectUris = new Set(redirectUris).size === redirectUris.length

  if (!hasUniqueRedirectUris) {
    return context.json({
      error: 'Invalid request body: redirectUris must be unique',
    }, 400)
  }

  const initialSecret = generateRandomString(32)
  const secretHash = await hashString(initialSecret)
  const timestamp = new Date()
  const insertedClients = await db
    .insert(oauthClients)
    .values({
      name,
      clientSecretHash: secretHash,
      redirectUris: JSON.stringify(redirectUris),
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning({
      clientId: oauthClients.clientId,
      createdAt: oauthClients.createdAt,
      updatedAt: oauthClients.updatedAt,
    })
  const [createdClient] = insertedClients

  if (createdClient === undefined) {
    return context.json({ error: 'Failed to create OAuth client' }, 500)
  }

  return context.json({
    client: {
      id: createdClient.clientId,
      name,
      redirectUris,
      createdAt: createdClient.createdAt.toISOString(),
      updatedAt: createdClient.updatedAt.toISOString(),
    },
    clientSecret: initialSecret,
  }, 201)
})

/**
 * POST /admin/oauth-clients/:id/rotate-secret
 * Generate and rotate OAuth client secret.
 * Secret is returned once in response and never stored in plaintext.
 */
admin.post('/oauth-clients/:id/rotate-secret', async (context) => {
  const db = context.get('dbHttp')
  const clientIdResult = v.safeParse(OAuthClientIdParamSchema, context.req.param('id'))

  if (!clientIdResult.success) {
    return context.json({ error: 'Invalid client ID' }, 400)
  }

  const clientId = clientIdResult.output
  const clientSecret = generateRandomString(32)
  const clientSecretHash = await hashString(clientSecret)
  const updatedAt = new Date()

  const updatedClient = await db
    .update(oauthClients)
    .set({
      clientSecretHash,
      updatedAt,
    })
    .where(eq(oauthClients.clientId, clientId))
    .returning({
      clientId: oauthClients.clientId,
    })

  if (updatedClient.length === 0) {
    return context.json({ error: 'Client not found' }, 404)
  }

  return context.json({
    clientId,
    clientSecret,
    updatedAt: updatedAt.toISOString(),
  })
})

/**
 * DELETE /admin/oauth-clients/:id
 * Delete registered OAuth client.
 */
admin.delete('/oauth-clients/:id', async (context) => {
  const db = context.get('dbHttp')
  const clientIdResult = v.safeParse(OAuthClientIdParamSchema, context.req.param('id'))

  if (!clientIdResult.success) {
    return context.json({ error: 'Invalid client ID' }, 400)
  }

  const clientId = clientIdResult.output

  const deletedClient = await db
    .delete(oauthClients)
    .where(eq(oauthClients.clientId, clientId))
    .returning({
      clientId: oauthClients.clientId,
    })

  if (deletedClient.length === 0) {
    return context.json({ error: 'Client not found' }, 404)
  }

  return context.json({
    success: true,
    clientId,
  })
})

export { admin }
