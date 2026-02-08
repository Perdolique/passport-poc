# Schema

Database schema for Passport backend (`backend/src/db/schema.ts`).

## Tables

### auth_providers

Available authentication methods (OAuth providers and special providers).

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT (PK) | Provider identifier (`anonymous`, `twitch`, etc.) |
| `name` | TEXT | Display name |
| `type` | TEXT | Provider type (`anonymous` or `oauth`) |
| `is_active` | INTEGER (boolean) | Provider enabled/disabled flag, default `true` |
| `config` | TEXT (JSON, nullable) | Provider-specific configuration |
| `created_at` | INTEGER (timestamp) | Creation timestamp |
| `updated_at` | INTEGER (timestamp) | Last update timestamp |

### users

User accounts.

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT (PK) | UUID v4 |
| `nickname` | TEXT | Required immutable nickname |
| `role` | TEXT | User role ('user' or 'admin'), defaults to 'user' |
| `created_at` | INTEGER (timestamp) | Account creation time |

Indexes:

- `users_nickname_idx` (unique on `nickname`)
- `users_created_at_idx` (on `created_at`)

Note: there is no `users.is_anonymous` column; anonymity is computed from linked OAuth accounts.

### oauth_clients

Third-party clients using Passport OAuth2 authorization server.

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT (PK) | Client identifier |
| `name` | TEXT | Human-readable client name |
| `client_secret_hash` | TEXT | Hashed client secret (plaintext is never stored) |
| `redirect_uris` | TEXT | JSON array of allowed redirect URIs |
| `created_at` | INTEGER (timestamp) | Creation timestamp |
| `updated_at` | INTEGER (timestamp) | Last update timestamp |

### sessions

Active user sessions with hashed tokens.

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT (PK) | UUID v4 |
| `token_hash` | TEXT (unique) | SHA-256 hash of session token |
| `user_id` | TEXT (FK → users) | Owner user, cascades on delete |
| `expires_at` | INTEGER (timestamp) | Session expiration (30 days from creation) |
| `created_at` | INTEGER (timestamp) | Session creation time |

### oauth_accounts

Links external OAuth providers to users.

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT (PK) | UUID v4 |
| `provider_id` | TEXT (FK → auth_providers) | Auth provider identifier, cascades on delete |
| `provider_user_id` | TEXT | User ID from provider |
| `user_id` | TEXT (FK → users) | Linked user, cascades on delete |
| `access_token` | TEXT | OAuth access token |
| `refresh_token` | TEXT (nullable) | OAuth refresh token |
| `token_expires_at` | INTEGER (timestamp, nullable) | Token expiration |
| `created_at` | INTEGER (timestamp) | Record creation time |
| `updated_at` | INTEGER (timestamp) | Last update time |

Indexes:

- `oauth_accounts_provider_user_idx` (unique composite on `provider_id`, `provider_user_id`)

### authorization_codes

Temporary OAuth2 authorization codes (authorization code flow).

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT (PK) | UUID v4 |
| `code_hash` | TEXT (unique) | SHA-256 hash of authorization code |
| `client_id` | TEXT (FK → oauth_clients) | OAuth client, cascades on delete |
| `user_id` | TEXT (FK → users) | Authorized user, cascades on delete |
| `redirect_uri` | TEXT | Redirect URI used in authorize request |
| `scope` | TEXT (nullable) | Requested scope string |
| `code_challenge` | TEXT (nullable) | PKCE code challenge |
| `code_challenge_method` | TEXT (nullable) | PKCE method (`S256` or `plain`) |
| `expires_at` | INTEGER (timestamp) | Code expiration timestamp |
| `created_at` | INTEGER (timestamp) | Record creation time |

### access_tokens

OAuth2 access tokens issued to third-party clients.

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT (PK) | UUID v4 |
| `token_hash` | TEXT (unique) | SHA-256 hash of access token |
| `client_id` | TEXT (FK → oauth_clients) | OAuth client, cascades on delete |
| `user_id` | TEXT (FK → users) | Token owner, cascades on delete |
| `scope` | TEXT (nullable) | Granted scope string |
| `expires_at` | INTEGER (timestamp) | Access token expiration |
| `created_at` | INTEGER (timestamp) | Record creation time |

### refresh_tokens

OAuth2 refresh tokens used to mint new access tokens.

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT (PK) | UUID v4 |
| `token_hash` | TEXT (unique) | SHA-256 hash of refresh token |
| `client_id` | TEXT (FK → oauth_clients) | OAuth client, cascades on delete |
| `user_id` | TEXT (FK → users) | Token owner, cascades on delete |
| `scope` | TEXT (nullable) | Granted scope string |
| `expires_at` | INTEGER (timestamp) | Refresh token expiration |
| `created_at` | INTEGER (timestamp) | Record creation time |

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

## Schema Location

Source: `backend/src/db/schema.ts`
Relations: `backend/src/db/relations.ts`
