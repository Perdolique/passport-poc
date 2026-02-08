// oxlint-disable max-lines
import type { AuthProviderId, AuthProviderType } from '@/types'
import { sqliteTable, text, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core'

/**
 * Base OAuth configuration shared by most providers
 * NOTE: clientId and clientSecret are stored in environment variables for security
 */
interface BaseOAuthConfig {
  authorizationUrl: string;
  tokenUrl: string;
  scopes?: string;
  // Default: ' ' (space)
  scopesSeparator?: string;
}

interface AnonymousProviderConfig {
  provider: 'anonymous';
}

/**
 * Provider-specific configuration types
 * Discriminated union based on provider id
 */
type TwitchProviderConfig = BaseOAuthConfig & {
  provider: 'twitch';
  userInfoUrl: string;
  apiBaseUrl?: string;
}

type ProviderConfig =
  AnonymousProviderConfig |
  TwitchProviderConfig

/** User roles enum */
type UserRole = 'user' | 'admin'

/**
 * Auth providers table - configurable authentication methods
 * Includes both OAuth providers (twitch, google) and special methods (anonymous)
 * All provider-specific config stored in metadata JSON for flexibility
 */
const authProviders = sqliteTable('auth_providers', {
  /** Predefined provider IDs ('anonymous', 'twitch') */
  id:
    text('id')
    .primaryKey()
    .$type<AuthProviderId>(),

  name:
    text('name')
    .notNull(),

  /** Provider type ('oauth' or 'anonymous') */
  type:
    text('type')
    .notNull()
    .$type<AuthProviderType>(),

  /** Whether the provider is currently enabled or  */
  isActive:
    integer('is_active', {
      mode: 'boolean',
    })
    .notNull()
    .default(true),

  // Provider-specific configuration (JSON serialized)
  // Contains OAuth credentials, URLs, and custom settings per provider
  config:
    text('config', {
      mode: 'json',
    })
    .$type<ProviderConfig | null>(),

  createdAt:
    integer('created_at', {
      mode: 'timestamp'
    })
    .notNull()
    .$defaultFn(
      () => new Date()
    ),

  updatedAt:
    integer('updated_at', {
      mode: 'timestamp'
    })
    .notNull()
    .$defaultFn(
      () => new Date()
    ),
})

/**
 * Users table - stores all user accounts (both anonymous and linked)
 */
const users = sqliteTable('users', {
  id:
    text('id')
    .primaryKey(),

  nickname:
    text('nickname')
    .notNull(),

  role:
    text('role')
    .notNull()
    .default('user')
    .$type<UserRole>(),

  createdAt:
    integer('created_at', {
      mode: 'timestamp',
    })
    .notNull()
    .$defaultFn(
      () => new Date(),
    ),
}, (table) => [
  uniqueIndex('users_nickname_idx').on(table.nickname),
  index('users_created_at_idx').on(table.createdAt),
])

/**
 * OAuth clients table - registered applications that can authenticate via Passport
 * These are external services (SERVICE_1, SERVICE_2, etc.) that use "Login with Passport"
 */
const oauthClients = sqliteTable('oauth_clients', {
  id:
    text('id')
    .primaryKey(),

  name:
    text('name')
    .notNull(),

  // Hash of client secret for security (never store plaintext secret)
  clientSecretHash:
    text('client_secret_hash')
    .notNull(),

  // JSON array of allowed redirect URIs
  redirectUris:
    text('redirect_uris')
    .notNull(),

  createdAt:
    integer('created_at', {
      mode: 'timestamp',
    })
    .notNull()
    .$defaultFn(
      () => new Date(),
    ),

  updatedAt:
    integer('updated_at', {
      mode: 'timestamp',
    })
    .notNull()
    .$defaultFn(
      () => new Date(),
    ),
})

/**
 * Sessions table - stores active user sessions with opaque tokens
 * Token is hashed before storage for security
 */
const sessions = sqliteTable('sessions', {
  id:
    text('id')
    .primaryKey(),

  // Hash of session token for security (never store plaintext token)
  tokenHash:
    text('token_hash')
    .notNull()
    .unique(),

  userId:
    text('user_id')
    .notNull()
    .references(
      () => users.id,
      { onDelete: 'cascade' },
    ),

  expiresAt:
    integer('expires_at', {
      mode: 'timestamp',
    })
    .notNull(),

  createdAt:
    integer('created_at', {
      mode: 'timestamp',
    })
    .notNull()
    .$defaultFn(
      () => new Date(),
    ),
})

/**
 * OAuth accounts table - links external OAuth providers to users
 * Supports multiple providers per user (future: add more providers)
 */
const oauthAccounts = sqliteTable('oauth_accounts', {
  id:
    text('id')
    .primaryKey(),

  // Reference to auth_providers
  providerId:
    text('provider_id')
    .notNull()
    .references(
      () => authProviders.id,
      { onDelete: 'cascade' },
    ),

  providerUserId:
    text('provider_user_id')
    .notNull(),

  userId:
    text('user_id')
    .notNull()
    .references(
      () => users.id,
      { onDelete: 'cascade' },
    ),

  accessToken:
    text('access_token')
    .notNull(),

  refreshToken:
    text('refresh_token'),

  tokenExpiresAt:
    integer('token_expires_at', {
      mode: 'timestamp',
    }),

  createdAt:
    integer('created_at', {
      mode: 'timestamp',
    })
    .notNull()
    .$defaultFn(
      () => new Date(),
    ),

  updatedAt:
    integer('updated_at', {
      mode: 'timestamp',
    })
    .notNull()
    .$defaultFn(
      () => new Date(),
    ),
}, (table) => [
  uniqueIndex('oauth_accounts_provider_user_idx').on(table.providerId, table.providerUserId),
])

/**
 * Authorization codes table - temporary codes for OAuth2 authorization code flow
 * Used when external services authenticate via Passport
 */
const authorizationCodes = sqliteTable('authorization_codes', {
  id:
    text('id')
    .primaryKey(),

  codeHash:
    text('code_hash')
    .notNull()
    .unique(),

  clientId:
    text('client_id')
    .notNull()
    .references(
      () => oauthClients.id,
      { onDelete: 'cascade' },
    ),

  userId:
    text('user_id')
    .notNull()
    .references(
      () => users.id,
      { onDelete: 'cascade' },
    ),

  redirectUri:
    text('redirect_uri')
    .notNull(),

  // Space-separated scopes (optional for now)
  scope:
    text('scope'),

  // PKCE support
  codeChallenge:
    text('code_challenge'),

  // 'S256' or 'plain'
  codeChallengeMethod:
    text('code_challenge_method'),

  expiresAt:
    integer('expires_at', {
      mode: 'timestamp',
    })
    .notNull(),

  createdAt:
    integer('created_at', {
      mode: 'timestamp',
    })
    .notNull()
    .$defaultFn(
      () => new Date(),
    ),
})

/**
 * Access tokens table - tokens issued to OAuth clients for API access
 */
const accessTokens = sqliteTable('access_tokens', {
  id:
    text('id')
    .primaryKey(),

  tokenHash:
    text('token_hash')
    .notNull()
    .unique(),

  clientId:
    text('client_id')
    .notNull()
    .references(
      () => oauthClients.id,
      { onDelete: 'cascade' },
    ),

  userId:
    text('user_id')
    .notNull()
    .references(
      () => users.id,
      { onDelete: 'cascade' },
    ),

  scope:
    text('scope'),

  expiresAt:
    integer('expires_at', {
      mode: 'timestamp',
    })
    .notNull(),

  createdAt:
    integer('created_at', {
      mode: 'timestamp',
    })
    .notNull()
    .$defaultFn(
      () => new Date(),
    ),
})

/**
 * Refresh tokens table - long-lived tokens for obtaining new access tokens
 */
const refreshTokens = sqliteTable('refresh_tokens', {
  id:
    text('id')
    .primaryKey(),

  tokenHash:
    text('token_hash')
    .notNull()
    .unique(),

  clientId:
    text('client_id')
    .notNull()
    .references(
      () => oauthClients.id,
      { onDelete: 'cascade' },
    ),

  userId:
    text('user_id')
    .notNull()
    .references(
      () => users.id,
      { onDelete: 'cascade' },
    ),

  scope:
    text('scope'),

  expiresAt:
    integer('expires_at', {
      mode: 'timestamp',
    })
    .notNull(),

  createdAt:
    integer('created_at', {
      mode: 'timestamp',
    })
    .notNull()
    .$defaultFn(
      () => new Date(),
    ),
})

// Export types for use in application code
type User = typeof users.$inferSelect
type OAuthAccount = typeof oauthAccounts.$inferSelect

export {
  authProviders,
  users,
  oauthClients,
  sessions,
  oauthAccounts,
  authorizationCodes,
  accessTokens,
  refreshTokens,
}

export type {
  AuthProviderId,
  AuthProviderType,
  UserRole,
  User,
  OAuthAccount,
}
