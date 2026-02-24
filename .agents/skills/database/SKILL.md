---
name: database
description: Database operations for passport project. Use when working with database, schemas, tables, migrations, queries in this project.
---

# Database

This skill contains project-specific database configuration and query patterns for Passport.

## Stack

- **Database**: Neon PostgreSQL 18
- **ORM**: Drizzle ORM (beta)
- **Driver split**:
  - `neon-http` for regular queries
  - `neon-serverless` (WebSocket) for interactive transactions

## Project Structure

All paths are relative to monorepo root:

- `backend/src/db/schema.ts` - schema definitions (`pg-core`)
- `backend/src/db/relations.ts` - Drizzle relations (`defineRelations`)
- `backend/src/db/client.ts` - Neon HTTP/WS clients initialization
- `backend/migrations/` - generated and custom SQL migrations
- `backend/drizzle.config.ts` - Postgres migration config

## Commands

From monorepo root (recommended):

```bash
pnpm --filter backend db               # Drizzle Kit CLI
pnpm --filter backend db:generate      # Generate migration from schema changes
pnpm --filter backend db:migrate       # Apply migrations
pnpm --filter backend db:studio        # Open Drizzle Studio
```

## Custom Migrations

To create a custom migration (for example, seed data):

```bash
pnpm --filter backend db:generate --custom --name my_custom_migration
```

This creates an empty `migration.sql` file where you can write custom SQL.
Use `ON CONFLICT ... DO NOTHING` for idempotency.

Example seed migration:
`backend/migrations/20260215163247_seed_auth_providers/migration.sql`

## Initial Data

Default auth providers are created in a dedicated custom seed migration:

- `auth_providers.anonymous` (active)
- `auth_providers.twitch` (inactive by default, OAuth config prefilled)

OAuth clients are managed dynamically via admin API/UI (`/admin/oauth-clients`) and are not pre-seeded.

## User Model Notes

- `users.id` uses Postgres `uuid` with `uuidv7()` default.
- `users.nickname` is required for all users.
- `users_nickname_idx` enforces uniqueness.
- `users_created_at_idx` supports newest-first admin listing.
- `users.is_anonymous` column does not exist. Anonymous status is derived from linked `oauth_accounts`.

## Security Schema Notes

- `oauth_accounts` stores provider profile snapshot fields (`provider_login`, `provider_display_name`, `provider_profile_image_url`) and does not store provider access/refresh tokens.
- `oauth_accounts.provider_id` foreign key uses `ON DELETE CASCADE` and has `UNIQUE (user_id, provider_id)` plus `oauth_accounts_user_id_idx`.
- `refresh_tokens` includes rotation metadata: `family_id`, `rotated_from_id`, `revoked_at`.
- `refresh_tokens_family_id_idx` and `refresh_tokens_expires_at_idx` support family operations and cleanup scans.
- CHECK constraints enforce enum-like values for `users.role`, `auth_providers.type`, and `auth_providers.id`.

## References

- [references/schema.md](references/schema.md) - Project schema documentation
- [references/queries.md](references/queries.md) - Common query patterns
