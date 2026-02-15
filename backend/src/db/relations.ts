// oxlint-disable id-length
import { defineRelations } from 'drizzle-orm'
import * as schema from './schema'

/**
 * Drizzle ORM v2 relations definition
 * Using the new defineRelations() syntax
 */
export const relations = defineRelations(schema, (r) => {return {
  /**
   * Auth Providers (Twitch, Anonymous, etc.)
   * External authentication providers configured in the system
   */
  authProviders: {
    // One-to-many: A provider can have multiple OAuth accounts linked to it
    // Example: Multiple users can authenticate via Twitch
    oauthAccounts: r.many.oauthAccounts({
      from: r.authProviders.id,
      to: r.oauthAccounts.providerId,
    }),
  },

  /**
   * Users
   * All user accounts in the system (anonymous and OAuth-linked)
   */
  users: {
    // One-to-many: A user can have multiple active sessions
    // Example: User logged in on browser and mobile app simultaneously
    sessions: r.many.sessions({
      from: r.users.id,
      to: r.sessions.userId,
    }),

    // One-to-many: A user can link multiple OAuth providers
    // Example: User linked both Twitch and Google accounts
    oauthAccounts: r.many.oauthAccounts({
      from: r.users.id,
      to: r.oauthAccounts.userId,
    }),

    // One-to-many: Authorization codes issued for this user
    // Example: Multiple external services requesting user authorization
    authorizationCodes: r.many.authorizationCodes({
      from: r.users.id,
      to: r.authorizationCodes.userId,
    }),

    // One-to-many: Access tokens granted to external OAuth clients for this user
    // Example: Multiple services (SERVICE_1, SERVICE_2) accessing user data
    accessTokens: r.many.accessTokens({
      from: r.users.id,
      to: r.accessTokens.userId,
    }),

    // One-to-many: Refresh tokens issued to external OAuth clients for this user
    // Example: Long-lived tokens for multiple services to renew access
    refreshTokens: r.many.refreshTokens({
      from: r.users.id,
      to: r.refreshTokens.userId,
    }),
  },

  /**
   * Sessions
   * Active user sessions with opaque tokens
   */
  sessions: {
    // Many-to-one: Each session belongs to exactly one user
    // Allows accessing user data from session
    user: r.one.users({
      from: r.sessions.userId,
      to: r.users.id,
    }),
  },

  /**
   * OAuth Accounts
   * Links between users and external OAuth providers (Twitch, Google, etc.)
   */
  oauthAccounts: {
    // Many-to-one: Each OAuth account belongs to exactly one user
    // Allows accessing user data from OAuth account
    user: r.one.users({
      from: r.oauthAccounts.userId,
      to: r.users.id,
    }),

    // Many-to-one: Each OAuth account is linked to exactly one provider
    // Allows accessing provider configuration (Twitch, Google, etc.)
    provider: r.one.authProviders({
      from: r.oauthAccounts.providerId,
      to: r.authProviders.id,
    }),
  },

  /**
   * OAuth Clients
   * External applications that use Passport for "Login with Passport" functionality
   * Example: SERVICE_1, SERVICE_2
   */
  oauthClients: {
    // One-to-many: A client can have multiple authorization codes
    // Example: Multiple users authorizing the same external service
    authorizationCodes: r.many.authorizationCodes({
      from: r.oauthClients.clientId,
      to: r.authorizationCodes.clientId,
    }),

    // One-to-many: A client can have multiple access tokens
    // Example: Tokens for different users or multiple active tokens per user
    accessTokens: r.many.accessTokens({
      from: r.oauthClients.clientId,
      to: r.accessTokens.clientId,
    }),

    // One-to-many: A client can have multiple refresh tokens
    // Example: Long-lived tokens for different users
    refreshTokens: r.many.refreshTokens({
      from: r.oauthClients.clientId,
      to: r.refreshTokens.clientId,
    }),
  },

  /**
   * Authorization Codes
   * Temporary codes used in OAuth2 authorization code flow
   */
  authorizationCodes: {
    // Many-to-one: Each authorization code is issued to exactly one OAuth client
    // Allows identifying which external service requested authorization
    client: r.one.oauthClients({
      from: r.authorizationCodes.clientId,
      to: r.oauthClients.clientId,
    }),

    // Many-to-one: Each authorization code is issued for exactly one user
    // Allows identifying which user granted authorization
    user: r.one.users({
      from: r.authorizationCodes.userId,
      to: r.users.id,
    }),
  },

  /**
   * Access Tokens
   * Tokens issued to OAuth clients for API access on behalf of users
   */
  accessTokens: {
    // Many-to-one: Each access token is issued to exactly one OAuth client
    // Allows identifying which external service is making API requests
    client: r.one.oauthClients({
      from: r.accessTokens.clientId,
      to: r.oauthClients.clientId,
    }),

    // Many-to-one: Each access token is issued for exactly one user
    // Allows identifying which user's data is being accessed
    user: r.one.users({
      from: r.accessTokens.userId,
      to: r.users.id,
    }),
  },

  /**
   * Refresh Tokens
   * Long-lived tokens for obtaining new access tokens without re-authentication
   */
  refreshTokens: {
    // Many-to-one: Each refresh token is issued to exactly one OAuth client
    // Allows identifying which external service is refreshing access
    client: r.one.oauthClients({
      from: r.refreshTokens.clientId,
      to: r.oauthClients.clientId,
    }),

    // Many-to-one: Each refresh token is issued for exactly one user
    // Allows identifying which user's session is being refreshed
    user: r.one.users({
      from: r.refreshTokens.userId,
      to: r.users.id,
    }),
  },
}})
