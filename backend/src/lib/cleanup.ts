import { lt } from 'drizzle-orm'
import type { Database } from '../db/client'
import { sessions, authorizationCodes, accessTokens, refreshTokens } from '../db/schema'

interface CleanupResult {
  accessTokens: number;
  authorizationCodes: number;
  refreshTokens: number;
  sessions: number;
}

async function cleanupExpiredAuthData(db: Database): Promise<CleanupResult> {
  const now = new Date()

  const deletedSessions = await db.delete(sessions).where(
    lt(sessions.expiresAt, now)
  ).returning({
    id: sessions.id,
  })

  const deletedAuthorizationCodes = await db.delete(authorizationCodes).where(
    lt(authorizationCodes.expiresAt, now)
  ).returning({
    id: authorizationCodes.id,
  })

  const deletedAccessTokens = await db.delete(accessTokens).where(
    lt(accessTokens.expiresAt, now)
  ).returning({
    id: accessTokens.id,
  })

  const deletedRefreshTokens = await db.delete(refreshTokens).where(
    lt(refreshTokens.expiresAt, now)
  ).returning({
    id: refreshTokens.id,
  })

  return {
    accessTokens: deletedAccessTokens.length,
    authorizationCodes: deletedAuthorizationCodes.length,
    refreshTokens: deletedRefreshTokens.length,
    sessions: deletedSessions.length,
  }
}

export {
  cleanupExpiredAuthData,
}
