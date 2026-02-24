# Schema

Database schema for Passport backend (`backend/src/db/schema.ts`).

## Dialect and ID strategy

- Dialect: PostgreSQL (Neon, Postgres 18)
- Internal primary keys (`users`, `sessions`, `oauth_accounts`, `authorization_codes`, `access_tokens`, `refresh_tokens`) use `uuid` with `DEFAULT uuidv7()`
- Domain keys stay text-based:
  - `auth_providers.id` (`anonymous`, `twitch`)
  - `oauth_clients.id` (human-readable client id)

## Tables

### auth_providers

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT (PK) | Provider identifier (`anonymous`, `twitch`) |
| `name` | TEXT | Display name |
| `type` | TEXT | Provider type (`anonymous` or `oauth`) |
| `is_active` | BOOLEAN | Provider enabled/disabled flag, default `true` |
| `config` | JSONB (nullable) | Provider-specific configuration |
| `created_at` | TIMESTAMPTZ | Creation timestamp |
| `updated_at` | TIMESTAMPTZ | Last update timestamp |

Checks:
- `auth_providers_id_check`
- `auth_providers_type_check`

### users

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID (PK, default `uuidv7()`) | User identifier |
| `nickname` | TEXT | Required immutable nickname |
| `role` | TEXT | User role (`user` or `admin`), default `user` |
| `created_at` | TIMESTAMPTZ | Account creation time |

Indexes:
- `users_nickname_idx` (unique)
- `users_created_at_idx`

### oauth_clients

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT (PK) | Client identifier |
| `name` | TEXT | Human-readable client name |
| `client_secret_hash` | TEXT | Hashed client secret |
| `redirect_uris` | TEXT | JSON array of redirect URIs |
| `created_at` | TIMESTAMPTZ | Creation timestamp |
| `updated_at` | TIMESTAMPTZ | Last update timestamp |

### sessions

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID (PK, default `uuidv7()`) | Session id |
| `token_hash` | TEXT (unique) | SHA-256 hash of session token |
| `user_id` | UUID (FK → users) | Owner user, `ON DELETE CASCADE` |
| `expires_at` | TIMESTAMPTZ | Session expiration |
| `created_at` | TIMESTAMPTZ | Session creation time |

### oauth_accounts

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID (PK, default `uuidv7()`) | OAuth account id |
| `provider_id` | TEXT (FK → auth_providers) | Provider identifier, `ON DELETE CASCADE` |
| `provider_user_id` | TEXT | User id from provider |
| `user_id` | UUID (FK → users) | Linked user, `ON DELETE CASCADE` |
| `provider_login` | TEXT (nullable) | Provider login snapshot |
| `provider_display_name` | TEXT (nullable) | Provider display name snapshot |
| `provider_profile_image_url` | TEXT (nullable) | Provider avatar URL snapshot |
| `created_at` | TIMESTAMPTZ | Creation timestamp |
| `updated_at` | TIMESTAMPTZ | Last update timestamp |

Indexes:
- `oauth_accounts_provider_user_idx` (unique, `provider_id + provider_user_id`)
- `oauth_accounts_user_provider_idx` (unique, `user_id + provider_id`)
- `oauth_accounts_user_id_idx` (`user_id`)

### authorization_codes

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID (PK, default `uuidv7()`) | Authorization code record id |
| `code_hash` | TEXT (unique) | SHA-256 hash of code |
| `client_id` | TEXT (FK → oauth_clients) | OAuth client, `ON DELETE CASCADE` |
| `user_id` | UUID (FK → users) | Authorized user, `ON DELETE CASCADE` |
| `redirect_uri` | TEXT | Redirect URI |
| `scope` | TEXT (nullable) | Requested scopes |
| `code_challenge` | TEXT (nullable) | PKCE challenge |
| `code_challenge_method` | TEXT (nullable) | PKCE method |
| `expires_at` | TIMESTAMPTZ | Code expiration |
| `created_at` | TIMESTAMPTZ | Record creation |

### access_tokens

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID (PK, default `uuidv7()`) | Access token record id |
| `token_hash` | TEXT (unique) | SHA-256 hash of access token |
| `client_id` | TEXT (FK → oauth_clients) | OAuth client, `ON DELETE CASCADE` |
| `user_id` | UUID (FK → users) | Token owner, `ON DELETE CASCADE` |
| `scope` | TEXT (nullable) | Granted scopes |
| `expires_at` | TIMESTAMPTZ | Access token expiration |
| `created_at` | TIMESTAMPTZ | Record creation |

### refresh_tokens

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID (PK, default `uuidv7()`) | Refresh token record id |
| `token_hash` | TEXT (unique) | SHA-256 hash of refresh token |
| `client_id` | TEXT (FK → oauth_clients) | OAuth client, `ON DELETE CASCADE` |
| `user_id` | UUID (FK → users) | Token owner, `ON DELETE CASCADE` |
| `family_id` | UUID (default `uuidv7()`) | Rotation family id |
| `rotated_from_id` | UUID (FK → refresh_tokens, nullable) | Previous token in chain |
| `revoked_at` | TIMESTAMPTZ (nullable) | Revocation timestamp |
| `scope` | TEXT (nullable) | Granted scopes |
| `expires_at` | TIMESTAMPTZ | Refresh token expiration |
| `created_at` | TIMESTAMPTZ | Record creation |

Indexes:
- `refresh_tokens_family_id_idx`
- `refresh_tokens_expires_at_idx`

## Relations

- `auth_providers` → `oauth_accounts`: one-to-many
- `users` → `sessions`: one-to-many
- `users` → `oauth_accounts`: one-to-many
- `users` → `authorization_codes`: one-to-many
- `users` → `access_tokens`: one-to-many
- `users` → `refresh_tokens`: one-to-many
- `oauth_clients` → `authorization_codes`: one-to-many
- `oauth_clients` → `access_tokens`: one-to-many
- `oauth_clients` → `refresh_tokens`: one-to-many

## Schema location

- Source: `backend/src/db/schema.ts`
- Relations: `backend/src/db/relations.ts`
