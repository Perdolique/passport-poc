---
name: database
description: Database operations for passport project. Use when working with database, schemas, tables, migrations, queries in this project.
---

# Database

This skill contains project-specific database configuration and query patterns for Passport.

## Stack

- **Database**: Cloudflare D1 (SQLite)
- **ORM**: Drizzle ORM (beta)

## Project Structure

All paths are relative to monorepo root:

- `backend/src/db/schema.ts` - schema definitions
- `backend/src/db/relations.ts` - Drizzle relations (`defineRelations`)
- `backend/src/db/client.ts` - database client initialization
- `backend/migrations/` - generated and custom SQL migrations
- `backend/drizzle.config.ts` - remote D1 migration config
- `backend/drizzle.local.config.ts` - local D1 migration config

## Commands

From monorepo root (recommended):

```bash
pnpm --filter backend db               # Drizzle Kit CLI
pnpm --filter backend db:generate      # Generate migration from schema changes
pnpm --filter backend db:migrate:local # Apply migrations to local D1
pnpm --filter backend db:migrate       # Apply migrations to remote D1
pnpm --filter backend db:studio        # Open Drizzle Studio (remote D1 config)
pnpm --filter backend db:studio:local  # Open Drizzle Studio (local D1 config)
```

## Custom Migrations

To create a custom migration (e.g., for seed data):

```bash
pnpm --filter backend db:generate --custom --name my_custom_migration
```

This creates an empty `migration.sql` file where you can write custom SQL.
Use `INSERT OR IGNORE` for idempotency.

Example seed migration:
`backend/migrations/20260201145801_seed_initial_data/migration.sql`

## Initial Data

The project includes a seed migration that automatically populates:

- `auth_providers.anonymous` (active)
- `auth_providers.twitch` (inactive by default, OAuth config prefilled)

This runs when you apply migrations with `db:migrate:local` or `db:migrate`.

OAuth clients are managed dynamically via admin API/UI (`/admin/oauth-clients`) and are not pre-seeded.

## User Model Notes

- `users.nickname` is required for all users.
- `users_nickname_idx` enforces uniqueness.
- `users_created_at_idx` supports newest-first admin listing.
- Legacy rows are backfilled deterministically during migration as `legacy-<user_id_without_dashes>`.
- `users.is_anonymous` column was removed. Anonymous status is derived by checking linked `oauth_accounts`.

## Security Schema Notes

- `oauth_accounts` stores provider profile snapshot fields (`provider_login`, `provider_display_name`, `provider_profile_image_url`) and does not store provider access/refresh tokens.
- `oauth_accounts.provider_id` foreign key uses `ON DELETE CASCADE` and has `UNIQUE (user_id, provider_id)` plus `oauth_accounts_user_id_idx`.
- `refresh_tokens` includes rotation metadata: `family_id`, `rotated_from_id`, `revoked_at`.
- `refresh_tokens_family_id_idx` and `refresh_tokens_expires_at_idx` support family operations and cleanup scans.
- CHECK constraints enforce enum-like values for `users.role`, `auth_providers.type`, and `auth_providers.id`.

## References

- [references/schema.md](references/schema.md) - Project schema documentation
- [references/queries.md](references/queries.md) - Common query patterns
