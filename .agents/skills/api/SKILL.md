---
name: api
description: API endpoints reference for the "passport" service. Use when working with routes, adding new endpoints, understanding request/response formats, or debugging API behavior.
---

# API Endpoints

## Health Check

- **GET** `/` - Returns service status
  - Response: `{ status: "ok" }`

## Authentication

### GET `/auth/login`

- Browser login bridge used by OAuth2 authorization flow.
- Query params:
  - `redirect` (required) - must be a safe local `/oauth/authorize?...` path.
  - Required query fields inside `redirect`: `response_type=code`, `client_id`, `redirect_uri`.
- Success: `302` redirect to `${FRONTEND_URL}/login?redirect=/api/oauth/authorize?...`.
- Errors: `400 { error: "invalid_request", description }` for missing/invalid `redirect`.

### POST `/auth/anonymous`

- Creates anonymous user and session.
- Requires provider `anonymous` to be active.
- Response: `{ userId, isAnonymous: true, expiresAt }`.
- Side effects: sets `__Host-session_token` cookie (legacy read fallback is supported during migration).
- Errors:
  - `403 { error: "Anonymous authentication is disabled" }`
  - `500 { error: "Failed to generate nickname" }`

### GET `/auth/twitch`

- Initiates Twitch OAuth flow (PKCE).
- Query params:
  - `link` (optional) - set to `"true"` to link Twitch to current session instead of login/register.
  - `redirect` (optional) - safe relative frontend path forwarded to frontend callback after success.
- Success: `302` redirect to Twitch authorization URL.
- Side effects: sets short-lived OAuth state/verifier cookies.
- Errors:
  - `403 { error: "Twitch authentication is disabled" }`

### GET `/auth/twitch/callback`

- Handles Twitch OAuth callback.
- Query params: `code` and `state` (required), `error` and `error_description` (optional).
- Modes:
  - Login/register mode (default): logs in or creates user, then sets `__Host-session_token` cookie.
  - Link mode (`link=true` from `/auth/twitch`): links Twitch account to currently authenticated user.
- Success: `302` redirect to `${FRONTEND_URL}/auth/callback` (includes `?redirect=...` when provided).
- Errors:
  - `400` for OAuth callback errors, missing params, invalid state, missing verifier
  - `401 { error: "Authentication required for linking" }` in link mode without valid session
  - `409 { error: "This Twitch account is already linked to another user" }`
  - `500 { error: "Authentication failed" }`

### Session Management

- **GET** `/auth/session` - Get current user session
  - Auth: required (session cookie or `Authorization: Bearer <session_token>`)
  - Response:
    - `{ id, role, nickname, twitchUser }`
    - `twitchUser` is either `null` or `{ id, login, displayName, profileImageUrl }`
    - `twitchUser` is built from local provider snapshot fields (no runtime Twitch API call)
  - Errors:
    - `401 { error: "No session token provided" }`
    - `401 { error: "Invalid or expired session" }`
    - `401 { error: "User not found" }`

- **POST** `/auth/logout` - Logout and invalidate session
  - Auth: optional (reads cookie or Bearer token if present)
  - Side effects: clears `__Host-session_token` cookie and deletes session when token exists
  - Response: `{ success: true }`

## Admin

All admin endpoints use middleware `requireAuth()` then `requireAdmin()`.
Authentication for admin routes currently relies on session cookie auth (`__Host-session_token` with legacy fallback).

- **GET** `/admin/auth-providers` - Get list of authentication providers
  - Auth: required (admin only)
  - Response: `{ providers: [{ id, name, type, isActive }] }`

- **PATCH** `/admin/auth-providers/:id` - Update auth provider status
  - Auth: required (admin only)
  - Param: `id` must be one of `twitch`, `anonymous`
  - Body: `{ isActive: boolean }`
  - Response: `{ provider: { id, name, type, isActive } }`
  - Errors: `400` invalid param/body, `404` provider not found

- **GET** `/admin/oauth-clients` - Get list of registered OAuth clients
  - Auth: required (admin only)
  - Response: `{ clients: [{ id, name, redirectUris, createdAt, updatedAt }] }`

- **GET** `/admin/users` - Get latest users or search users by nickname
  - Auth: required (admin only)
  - Query params:
    - `q` (optional; trimmed)
    - if provided, must match `/^[a-zA-Z0-9-]+$/` and max length `64`
  - Behavior:
    - without `q`: returns latest 10 users
    - with `q`: case-insensitive partial nickname search, limited to 10 users
  - Response: `{ users: [{ id, nickname, role, createdAt }] }`

- **GET** `/admin/users/:userId` - Get a specific user details
  - Auth: required (admin only)
  - Response: `{ user: { id, nickname, role, createdAt, providers: [{ id, name, type, linkedAt }] } }`
  - Errors: `400` invalid user ID, `404` user not found

- **DELETE** `/admin/users/:userId` - Delete a specific non-admin user
  - Auth: required (admin only)
  - Response: `{ success: true, userId }`
  - Errors:
    - `400` invalid user ID
    - `404` user not found
    - `409` when attempting to delete an admin user

- **POST** `/admin/oauth-clients` - Register a new OAuth client (third-party app)
  - Auth: required (admin only)
  - Body: `{ id, name, redirectUris }`
  - Validation:
    - `id`: 3-64 chars, regex `^[a-zA-Z0-9][a-zA-Z0-9_-]*$`
    - `name`: 1-120 chars
    - `redirectUris`: non-empty array of unique valid `http/https` URLs
    - `clientSecret` cannot be provided manually
  - Response: `{ client: { id, name, redirectUris, createdAt, updatedAt }, clientSecret }`
  - Status: `201 Created`
  - `clientSecret` is shown once at create time
  - Errors: `400` invalid body/JSON, `409` client already exists

- **POST** `/admin/oauth-clients/:id/rotate-secret` - Rotate OAuth client secret
  - Auth: required (admin only)
  - Response: `{ clientId, clientSecret, updatedAt }`
  - Errors: `400` invalid client ID, `404` client not found

- **DELETE** `/admin/oauth-clients/:id` - Delete OAuth client
  - Auth: required (admin only)
  - Response: `{ success: true, clientId }`
  - Errors: `400` invalid client ID, `404` client not found

- Common admin middleware errors:
  - `401 { error: "Authentication required" }`
  - `401 { error: "Invalid or expired session" }`
  - `403 { error: "Admin access required" }`

## OAuth2 Provider

- **GET** `/oauth/authorize`
  - Query params:
    - required: `response_type=code`, `client_id`, `redirect_uri`
    - optional (compat mode): `state`, `scope`, `code_challenge`, `code_challenge_method`
    - strict mode (`SECURITY_STRICT_OAUTH21=true`) requires: `state`, `code_challenge`, `code_challenge_method=S256`
    - `plain` PKCE is rejected
  - Client/redirect URI are validated against registered OAuth clients.
  - If unauthenticated and browser navigation (`Accept: text/html`): redirects (`302`) to `/auth/login`.
  - If unauthenticated and `Accept: application/json`: returns `401 { error: "login_required", login_url }`
  - If authenticated: redirects (`302`) to client `redirect_uri` with `code` (and optional `state`).
  - Errors:
    - `400 unsupported_response_type`
    - `400 invalid_request` (missing params or bad PKCE method)
    - `400 invalid_client` or `400 invalid_redirect_uri`

- **POST** `/oauth/token`
  - Supports `application/json` and `application/x-www-form-urlencoded`.
  - Required client credentials for all grants: `client_id`, `client_secret`.
  - Supported `grant_type`:
    - `authorization_code`:
      - required: `code`, `redirect_uri`
      - required: `code_verifier` when strict mode is enabled or original auth request used PKCE
      - response: `{ access_token, token_type: "Bearer", expires_in, refresh_token, scope }`
    - `refresh_token`:
      - required: `refresh_token`
      - response: `{ access_token, token_type: "Bearer", expires_in, refresh_token, scope }`
      - refresh token is rotated on every successful refresh
      - reused revoked refresh token invalidates token family
  - Token lifetime:
    - access token: 1 hour
    - refresh token: 30 days
  - Errors:
    - `400 unsupported_grant_type`
    - `400 invalid_request`
    - `401 invalid_client`
    - `400 invalid_grant`

- **GET** `/oauth/userinfo`
  - Auth: `Authorization: Bearer <access_token>`
  - Response: `{ sub, nickname, is_anonymous, created_at }`
  - Errors: `401 invalid_token` (including expired token)

- **POST** `/oauth/revoke`
  - Supports `application/json` and `application/x-www-form-urlencoded`.
  - Requires client auth: `client_id`, `client_secret`
  - Body supports: `{ token, token_type_hint }` (`token` optional per RFC 7009)
  - Behavior: revokes access or refresh token in authenticated client scope.
  - Response (always): `{ success: true }`
