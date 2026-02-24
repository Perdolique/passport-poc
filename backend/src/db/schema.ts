// oxlint-disable max-lines
import type { AuthProviderId, AuthProviderType } from '@/types'
import {
  pgTable,
  text,
  boolean,
  timestamp,
  uuid,
  uniqueIndex,
  index,
  check,
  jsonb,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

/**
 * Base OAuth configuration shared by most providers
 * NOTE: clientId and clientSecret are stored in environment variables for security
 */
interface BaseOAuthConfig {
  authorizationUrl: string;
  tokenUrl: string;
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
 * Includes both OAuth providers (twitch) and special methods (anonymous)
 * All provider-specific config stored in metadata JSON for flexibility
 */
const authProviders = pgTable('auth_providers', {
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

  /** Whether the provider is currently enabled */
  isActive:
    boolean('is_active')
      .notNull()
      .default(true),

  // Provider-specific configuration (JSON serialized)
  config:
    jsonb('config')
      .$type<ProviderConfig | null>(),

  createdAt:
    timestamp('created_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),

  updatedAt:
    timestamp('updated_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
}, (table) => [
  check(
    'auth_providers_id_check',
    sql`${table.id} in ('anonymous', 'twitch')`
  ),
  check(
    'auth_providers_type_check',
    sql`${table.type} in ('anonymous', 'oauth')`
  ),
])

/**
 * Users table - stores all user accounts (both anonymous and linked)
 */
const users = pgTable('users', {
  id:
    uuid('id')
      .primaryKey()
      .notNull()
      .default(sql`uuidv7()`),

  nickname:
    text('nickname')
      .notNull(),

  role:
    text('role')
      .notNull()
      .default('user')
      .$type<UserRole>(),

  createdAt:
    timestamp('created_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
}, (table) => [
  check(
    'users_role_check',
    sql`${table.role} in ('user', 'admin')`
  ),
  uniqueIndex('users_nickname_idx').on(table.nickname),
  index('users_created_at_idx').on(table.createdAt),
])

/**
 * OAuth clients table - registered applications that can authenticate via Passport
 */
const oauthClients = pgTable('oauth_clients', {
  id:
    uuid('id')
      .primaryKey()
      .notNull()
      .default(sql`uuidv7()`),

  clientId:
    text('client_id')
      .notNull()
      .default(sql`gen_random_uuid()::text`),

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
    timestamp('created_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),

  updatedAt:
    timestamp('updated_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
}, (table) => [
  uniqueIndex('oauth_clients_client_id_idx').on(table.clientId),
])

/**
 * Sessions table - stores active user sessions with opaque tokens
 * Token is hashed before storage for security
 */
const sessions = pgTable('sessions', {
  id:
    uuid('id')
      .primaryKey()
      .notNull()
      .default(sql`uuidv7()`),

  // Hash of session token for security (never store plaintext token)
  tokenHash:
    text('token_hash')
      .notNull()
      .unique(),

  userId:
    uuid('user_id')
      .notNull()
      .references(
        () => users.id,
        { onDelete: 'cascade' },
      ),

  expiresAt:
    timestamp('expires_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull(),

  createdAt:
    timestamp('created_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
})

/**
 * OAuth accounts table - links external OAuth providers to users
 */
const oauthAccounts = pgTable('oauth_accounts', {
  id:
    uuid('id')
      .primaryKey()
      .notNull()
      .default(sql`uuidv7()`),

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
    uuid('user_id')
      .notNull()
      .references(
        () => users.id,
        { onDelete: 'cascade' },
      ),

  providerLogin:
    text('provider_login'),

  providerDisplayName:
    text('provider_display_name'),

  providerProfileImageUrl:
    text('provider_profile_image_url'),

  createdAt:
    timestamp('created_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),

  updatedAt:
    timestamp('updated_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
}, (table) => [
  uniqueIndex('oauth_accounts_provider_user_idx').on(table.providerId, table.providerUserId),
  uniqueIndex('oauth_accounts_user_provider_idx').on(table.userId, table.providerId),
  index('oauth_accounts_user_id_idx').on(table.userId),
])

/**
 * Authorization codes table - temporary codes for OAuth2 authorization code flow
 */
const authorizationCodes = pgTable('authorization_codes', {
  id:
    uuid('id')
      .primaryKey()
      .notNull()
      .default(sql`uuidv7()`),

  codeHash:
    text('code_hash')
      .notNull()
      .unique(),

  clientId:
    text('client_id')
      .notNull()
      .references(
        () => oauthClients.clientId,
        { onDelete: 'cascade' },
      ),

  userId:
    uuid('user_id')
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

  // 'S256'
  codeChallengeMethod:
    text('code_challenge_method'),

  expiresAt:
    timestamp('expires_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull(),

  createdAt:
    timestamp('created_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
})

/**
 * Access tokens table - tokens issued to OAuth clients for API access
 */
const accessTokens = pgTable('access_tokens', {
  id:
    uuid('id')
      .primaryKey()
      .notNull()
      .default(sql`uuidv7()`),

  tokenHash:
    text('token_hash')
      .notNull()
      .unique(),

  clientId:
    text('client_id')
      .notNull()
      .references(
        () => oauthClients.clientId,
        { onDelete: 'cascade' },
      ),

  userId:
    uuid('user_id')
      .notNull()
      .references(
        () => users.id,
        { onDelete: 'cascade' },
      ),

  scope:
    text('scope'),

  expiresAt:
    timestamp('expires_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull(),

  createdAt:
    timestamp('created_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
})

/**
 * Refresh tokens table - long-lived tokens for obtaining new access tokens
 */
const refreshTokens = pgTable('refresh_tokens', {
  id:
    uuid('id')
      .primaryKey()
      .notNull()
      .default(sql`uuidv7()`),

  tokenHash:
    text('token_hash')
      .notNull()
      .unique(),

  clientId:
    text('client_id')
      .notNull()
      .references(
        () => oauthClients.clientId,
        { onDelete: 'cascade' },
      ),

  userId:
    uuid('user_id')
      .notNull()
      .references(
        () => users.id,
        { onDelete: 'cascade' },
      ),

  familyId:
    uuid('family_id')
      .notNull()
      .default(sql`uuidv7()`),

  rotatedFromId:
    uuid('rotated_from_id')
      .references(
        (): AnyPgColumn => refreshTokens.id,
        { onDelete: 'set null' },
      ),

  revokedAt:
    timestamp('revoked_at', {
      mode: 'date',
      withTimezone: true,
    }),

  scope:
    text('scope'),

  expiresAt:
    timestamp('expires_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull(),

  createdAt:
    timestamp('created_at', {
      mode: 'date',
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
}, (table) => [
  index('refresh_tokens_family_id_idx').on(table.familyId),
  index('refresh_tokens_expires_at_idx').on(table.expiresAt),
])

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
