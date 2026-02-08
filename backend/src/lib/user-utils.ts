import type { User, OAuthAccount } from '../db/schema'

/**
 * User with loaded OAuth accounts relation
 */
type UserWithOAuthAccounts = User & {
  oauthAccounts?: OAuthAccount[];
}

/**
 * Check if a user is anonymous (has no linked OAuth accounts)
 * @param user - User object with oauthAccounts relation loaded
 * @returns true if user has no OAuth accounts, false otherwise
 */
function isUserAnonymous(user: UserWithOAuthAccounts): boolean {
  return !user.oauthAccounts || user.oauthAccounts.length === 0
}

export { isUserAnonymous }
