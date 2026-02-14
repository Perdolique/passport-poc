import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

function readLatestSecurityMigration(): string {
  const currentFilePath = fileURLToPath(import.meta.url)
  const currentDirectory = dirname(currentFilePath)
  const migrationPath = join(currentDirectory, '../../../migrations/20260214210946_living_tana_nile/migration.sql')

  return readFileSync(migrationPath, 'utf8')
}

describe('security migration SQL', () => {
  it('should enforce oauth_accounts provider FK cascade and unique user/provider pair', () => {
    const sql = readLatestSecurityMigration()

    expect(sql).toContain('FOREIGN KEY (`provider_id`) REFERENCES `auth_providers`(`id`) ON DELETE CASCADE')
    expect(sql).toContain('CREATE UNIQUE INDEX `oauth_accounts_user_provider_idx` ON `oauth_accounts` (`user_id`, `provider_id`)')
    expect(sql).toContain('CREATE INDEX `oauth_accounts_user_id_idx` ON `oauth_accounts` (`user_id`)')
  })

  it('should include refresh token family lifecycle columns and indexes', () => {
    const sql = readLatestSecurityMigration()

    expect(sql).toContain('`family_id` text NOT NULL')
    expect(sql).toContain('`rotated_from_id` text REFERENCES `refresh_tokens`(`id`) ON DELETE SET NULL')
    expect(sql).toContain('`revoked_at` integer')
    expect(sql).toContain('CREATE INDEX `refresh_tokens_family_id_idx` ON `refresh_tokens` (`family_id`)')
    expect(sql).toContain('CREATE INDEX `refresh_tokens_expires_at_idx` ON `refresh_tokens` (`expires_at`)')
  })

  it('should include check constraints for enum-like columns', () => {
    const sql = readLatestSecurityMigration()

    expect(sql).toContain("CONSTRAINT `auth_providers_id_check` CHECK(`id` in ('anonymous', 'twitch'))")
    expect(sql).toContain("CONSTRAINT `auth_providers_type_check` CHECK(`type` in ('anonymous', 'oauth'))")
    expect(sql).toContain("CONSTRAINT `users_role_check` CHECK(`role` in ('user', 'admin'))")
  })
})
