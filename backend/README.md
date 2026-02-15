# Passport Backend

Authentication microservice for the Passport project. Handles anonymous user creation and OAuth authentication.

## Features

- 🔐 Anonymous authentication for quick onboarding
- 🎮 Twitch OAuth with PKCE support
- 🔗 Account linking (attach OAuth providers to existing users)
- 🍪 Secure host-only cookies (`__Host-*`) with legacy dual-read migration
- 📦 OAuth2 Authorization Server (OAuth 2.1 strict mode via feature flag)
- 🔁 Refresh token rotation with token-family reuse detection
- 🛡️ Origin-based CSRF protection for cookie-authenticated state-changing requests
- 🏷️ Auto-generated immutable nicknames for users
- 👑 Admin API for auth provider, OAuth client, and user management

## Tech Stack

- **Runtime**: Cloudflare Workers
- **Framework**: Hono
- **Database**: Cloudflare D1 (SQLite)
- **ORM**: Drizzle ORM

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm
- Cloudflare account (for deployment)

### Installation

From the monorepo root:

```bash
pnpm install
```

### Environment Variables

The project uses two configuration sources:

**1. `.env` file** (in monorepo root) — for secrets (gitignored):

```env
TWITCH_CLIENT_ID=your_twitch_client_id
TWITCH_CLIENT_SECRET=your_twitch_client_secret
SESSION_SECRET=generate_a_random_32_char_string_here
```

**2. `wrangler.jsonc`** — for non-secret variables:

```jsonc
"vars": {
  "TWITCH_REDIRECT_URI": "http://localhost:8787/auth/twitch/callback",
  "FRONTEND_URL": "http://localhost:1487",
  "CORS_ALLOWED_ORIGINS": "",
  "SECURITY_STRICT_OAUTH21": "false"
}
```

### Development

From the monorepo root:

```bash
pnpm dev:backend
```

Or from the backend directory:

```bash
cd backend
pnpm dev
```

Server starts at `http://localhost:8787`

### Database

From the monorepo root:

```bash
pnpm --filter backend db:generate      # Generate migrations from schema changes
pnpm --filter backend db:migrate:local # Apply migrations to local D1
pnpm --filter backend db:migrate       # Apply migrations (production)
pnpm --filter backend db:studio        # Open Drizzle Studio GUI (remote config)
pnpm --filter backend db:studio:local  # Open Drizzle Studio GUI (local config)
```

Or from the backend directory:

```bash
cd backend
pnpm db:generate
pnpm db:migrate:local
pnpm db:migrate
pnpm db:studio
```

#### Initial Data (Seed Migration)

The project includes custom seed migrations that populate:

- **Anonymous provider** (active by default)
- **Twitch provider** (inactive, requires configuration via admin UI)

This migration runs automatically when you first apply migrations:

```bash
pnpm --filter backend db:migrate:local  # For local development
pnpm --filter backend db:migrate        # For production
```

The migration is **idempotent** and safe to re-run multiple times.

**Note:** OAuth clients are not pre-seeded. Create third-party OAuth clients through admin endpoint `POST /admin/oauth-clients` (or Passport UI `/admin/oauth-clients`).

## API Endpoints

### Health Check

```
GET /
```

Returns service status.

---

### Anonymous Authentication

```
POST /auth/anonymous
```

Creates an anonymous user and session. Sets `__Host-session_token` cookie.

**Response:**

```json
{
  "userId": "uuid",
  "isAnonymous": true,
  "expiresAt": "2026-03-01T00:00:00.000Z"
}
```

_Note: `isAnonymous` is computed based on whether the user has linked OAuth accounts._

---

### Twitch OAuth

#### Initiate Flow

```
GET /auth/twitch
```

Redirects to Twitch authorization page with PKCE.

**Query Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `link` | string | Set to `"true"` to link Twitch to existing authenticated user |
| `redirect` | string | Optional safe relative frontend path (for example `/settings/security`) restored after frontend callback |

#### Callback

```
GET /auth/twitch/callback
```

Handles OAuth callback from Twitch. Creates user/session or links account.

On success, this endpoint responds with a redirect to frontend callback page:

- `${FRONTEND_URL}/auth/callback`
- If `redirect` was provided to `GET /auth/twitch`, it is forwarded as query parameter.
- In login mode, a new `__Host-session_token` cookie is set before redirect.

Error responses are JSON (`4xx`/`5xx`).

---

### Login Bridge for OAuth Authorization Flow

```text
GET /auth/login
```

Redirects browser users to Passport frontend login page while preserving a safe OAuth authorize return path.

**Query Parameters:**

| Name | Type | Required | Description |
|------|------|----------|-------------|
| `redirect` | string | Yes | Relative `/oauth/authorize?...` path to resume OAuth flow after login |

If `redirect` is invalid, returns `400 invalid_request`.

---

### Session Management

#### Validate Session

```text
GET /auth/session
```

Returns current user info from session cookie or `Authorization: Bearer <token>` header.

**Response:**

```json
{
  "id": "uuid",
  "role": "user",
  "nickname": "brisk-otter-a7k2m",
  "twitchUser": { ... }
}
```

_Note: User's anonymous status is determined by checking if they have any linked OAuth accounts._

#### Logout

```
POST /auth/logout
```

Invalidates current session and clears cookie.

**Response:**

```json
{
  "success": true
}
```

---

### Admin Endpoints

All admin endpoints require authenticated session and `admin` role.

#### Authentication Providers

```text
GET /admin/auth-providers
```

Returns available auth providers with active flags.

```text
PATCH /admin/auth-providers/:id
```

Body:

```json
{
  "isActive": true
}
```

#### OAuth Clients (Third-Party Apps)

```text
GET /admin/oauth-clients
```

Returns registered OAuth clients.

```text
POST /admin/oauth-clients
Content-Type: application/json
```

Body:

```json
{
  "id": "test-app-local",
  "name": "Test App (Local)",
  "redirectUris": [
    "http://localhost:1488/api/auth/callback"
  ]
}
```

`clientSecret` is generated by Passport and cannot be provided manually.

Response (`201`):

```json
{
  "client": {
    "id": "test-app-local",
    "name": "Test App (Local)",
    "redirectUris": [
      "http://localhost:1488/api/auth/callback"
    ],
    "createdAt": "2026-02-08T12:00:00.000Z",
    "updatedAt": "2026-02-08T12:00:00.000Z"
  },
  "clientSecret": "generated_secret_value"
}
```

`clientSecret` is returned once in this response and is not recoverable later.

```text
POST /admin/oauth-clients/:id/rotate-secret
```

Generates a brand-new `client_secret`, stores only its hash, and returns plaintext secret **once** in response.

Response (`200`):

```json
{
  "clientId": "test-app-local",
  "clientSecret": "generated_secret_value",
  "updatedAt": "2026-02-08T12:05:00.000Z"
}
```

```text
DELETE /admin/oauth-clients/:id
```

Deletes registered OAuth client.

Response (`200`):

```json
{
  "success": true,
  "clientId": "test-app-local"
}
```

#### Users

```text
GET /admin/users
```

Returns up to 10 users ordered by newest first (`createdAt DESC`, then `id DESC`).

Optional query:

- `q` - case-insensitive nickname search by partial match

```text
GET /admin/users/:userId
```

Returns user details and linked providers (without access/refresh tokens or other secrets).

```text
DELETE /admin/users/:userId
```

Deletes a non-admin user and cascades related auth records (sessions, OAuth links, and tokens).

Response (`200`):

```json
{
  "success": true,
  "userId": "user-123"
}
```

Errors:

- `400` - invalid user ID
- `404` - user not found
- `409` - admin users cannot be deleted

---

### OAuth2 Authorization Server

For external services using "Login with Passport".

#### Authorization Endpoint

```
GET /oauth/authorize
```

Unauthenticated behavior:

- API clients requesting JSON (`Accept: application/json`) receive:
  - `401 { error: "login_required", login_url }`
- Browser navigation requests (`Accept: text/html`) receive:
  - `302` redirect to `login_url`

**Query Parameters:**

| Name | Type | Required | Description |
|------|------|----------|-------------|
| `response_type` | string | Yes | Must be `"code"` |
| `client_id` | string | Yes | Registered client ID |
| `redirect_uri` | string | Yes | Must match registered URI |
| `state` | string | Conditionally | Required when `SECURITY_STRICT_OAUTH21=true` |
| `scope` | string | No | Requested scopes |
| `code_challenge` | string | Conditionally | Required when `SECURITY_STRICT_OAUTH21=true`; format must follow PKCE charset/length |
| `code_challenge_method` | string | Conditionally | Must be `"S256"` when PKCE is used (`plain` is rejected) |

#### Token Endpoint

```
POST /oauth/token
Content-Type: application/x-www-form-urlencoded
```

Also accepts `application/json`.

**For Authorization Code:**

| Name | Type | Description |
|------|------|-------------|
| `grant_type` | string | `"authorization_code"` |
| `code` | string | Authorization code |
| `redirect_uri` | string | Must match authorize request |
| `client_id` | string | Client ID |
| `client_secret` | string | Client secret |
| `code_verifier` | string | Required when strict mode is enabled or PKCE challenge was used |

**For Refresh Token:**

| Name | Type | Description |
|------|------|-------------|
| `grant_type` | string | `"refresh_token"` |
| `refresh_token` | string | Refresh token |
| `client_id` | string | Client ID |
| `client_secret` | string | Client secret |

Refresh grant returns both `access_token` and a newly rotated `refresh_token`. Reusing an already revoked refresh token revokes the whole token family.

#### UserInfo Endpoint

```
GET /oauth/userinfo
Authorization: Bearer <access_token>
```

Returns OAuth subject info for the access token owner.

```json
{
  "sub": "uuid",
  "nickname": "brisk-otter-a7k2m",
  "is_anonymous": false,
  "created_at": "2026-03-01T00:00:00.000Z"
}
```

#### Revoke Endpoint

```
POST /oauth/revoke
Content-Type: application/x-www-form-urlencoded
```

Body:

| Name | Type | Description |
|------|------|-------------|
| `client_id` | string | OAuth client ID (required) |
| `client_secret` | string | OAuth client secret (required) |
| `token` | string | Access or refresh token to revoke (optional per RFC 7009) |
| `token_type_hint` | string | Optional hint: `access_token` or `refresh_token` |

Response (`200`):

```json
{
  "success": true
}
```

Per RFC 7009 behavior, the endpoint still returns success when token is missing/unknown, but revocation is always scoped to the authenticated client.

## OAuth Flow Example

### 1. Anonymous → Twitch Linking

```bash
# 1. Create anonymous user
curl -X POST http://localhost:8787/auth/anonymous

# 2. Link Twitch account (with session cookie from step 1)
# Redirect user to:
http://localhost:8787/auth/twitch?link=true
```

### 2. Direct Twitch Authentication

```bash
# Redirect user to start OAuth flow
http://localhost:8787/auth/twitch
```

## Deployment

From the monorepo root:

```bash
pnpm --filter backend deploy
```

Or from the backend directory:

```bash
cd backend
pnpm deploy
```

Configure production secrets in Cloudflare dashboard or via:

```bash
wrangler secret put TWITCH_CLIENT_ID
wrangler secret put TWITCH_CLIENT_SECRET
wrangler secret put SESSION_SECRET
```

Set non-secret runtime vars in `wrangler.jsonc`:

- `TWITCH_REDIRECT_URI`
- `FRONTEND_URL`
- `CORS_ALLOWED_ORIGINS`
- `SECURITY_STRICT_OAUTH21`

Application-level in-memory rate limiting is intentionally not used in the Worker.
Cloudflare edge WAF rate limiting must be configured outside this repo:

- `/oauth/token`: `20/min` per `IP + client_id`
- `/auth/anonymous`: `10/min` per `IP`
- `/oauth/authorize`: `60/min` per `IP`
- `/auth/twitch`: `30/5min` per `IP`

## Testing

From the monorepo root:

```bash
pnpm test:typecheck  # Type checking
pnpm test:unit       # Unit tests (watch mode)
pnpm test:unit:ci    # Unit tests (CI mode)
```

Or from the backend directory:

```bash
cd backend
pnpm test:typecheck
pnpm test:unit
pnpm test:unit:ci
```

## License

Unlicense
