import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

function getMigrationsDirectoryPath(): string {
  const currentFilePath = fileURLToPath(import.meta.url)
  const currentDirectory = dirname(currentFilePath)

  return join(currentDirectory, '../../../migrations')
}

function readMigrationSqlByName(namePart: string): string {
  const migrationsDirectoryPath = getMigrationsDirectoryPath()
  const migrationFolders = readdirSync(migrationsDirectoryPath).toSorted()
  const migrationFolder = migrationFolders.find((folderName) => folderName.includes(namePart))

  if (migrationFolder === undefined) {
    throw new Error(`Migration with name part "${namePart}" was not found`)
  }

  const migrationPath = join(migrationsDirectoryPath, migrationFolder, 'migration.sql')

  return readFileSync(migrationPath, 'utf8')
}

function readBaselineMigrationSql(): string {
  const migrationsDirectoryPath = getMigrationsDirectoryPath()
  const migrationFolders = readdirSync(migrationsDirectoryPath).toSorted()
  const baselineMigrationFolder = migrationFolders.find((folderName) => !folderName.includes('seed_auth_providers'))

  if (baselineMigrationFolder === undefined) {
    throw new Error('Baseline migration was not found')
  }

  const migrationPath = join(migrationsDirectoryPath, baselineMigrationFolder, 'migration.sql')

  return readFileSync(migrationPath, 'utf8')
}

describe('security migration SQL', () => {
  it('should enforce oauth_accounts provider FK cascade and unique user/provider pair in baseline', () => {
    const sql = readBaselineMigrationSql()

    expect(sql).toContain('"id" uuid PRIMARY KEY DEFAULT uuidv7()')
    expect(sql).toContain('"family_id" uuid DEFAULT uuidv7() NOT NULL')
    expect(sql).toContain('FOREIGN KEY ("provider_id") REFERENCES "auth_providers"("id") ON DELETE CASCADE')
    expect(sql).toContain('CREATE UNIQUE INDEX "oauth_accounts_user_provider_idx" ON "oauth_accounts" ("user_id","provider_id")')
    expect(sql).toContain('CREATE INDEX "oauth_accounts_user_id_idx" ON "oauth_accounts" ("user_id")')
  })

  it('should include refresh token family lifecycle columns and indexes in baseline', () => {
    const sql = readBaselineMigrationSql()

    expect(sql).toContain('"family_id" uuid DEFAULT uuidv7() NOT NULL')
    expect(sql).toContain('"rotated_from_id" uuid')
    expect(sql).toContain('"revoked_at" timestamp with time zone')
    expect(sql).toContain('CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens" ("family_id")')
    expect(sql).toContain('CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens" ("expires_at")')
  })

  it('should include check constraints for enum-like columns in baseline', () => {
    const sql = readBaselineMigrationSql()

    expect(sql).toContain(`CONSTRAINT "auth_providers_id_check" CHECK ("id" in ('anonymous', 'twitch'))`)
    expect(sql).toContain(`CONSTRAINT "auth_providers_type_check" CHECK ("type" in ('anonymous', 'oauth'))`)
    expect(sql).toContain(`CONSTRAINT "users_role_check" CHECK ("role" in ('user', 'admin'))`)
  })

  it('should seed default auth providers in custom migration', () => {
    const sql = readMigrationSqlByName('seed_auth_providers')

    expect(sql).toContain(`INSERT INTO auth_providers (id, name, type, is_active, config, created_at, updated_at)`)
    expect(sql).toContain(`'anonymous'`)
    expect(sql).toContain(`'twitch'`)
    expect(sql).toMatch(/'twitch',\s*'Twitch',\s*'oauth',\s*true,/)
    expect(sql).not.toContain(`"scopes"`)
    expect(sql).not.toContain(`"scopesSeparator"`)
    expect(sql).toContain('ON CONFLICT (id) DO NOTHING')
  })
})
