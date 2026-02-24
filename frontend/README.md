# Passport Proof of Concept - Frontend

Nuxt 4 user-facing UI for Passport Proof of Concept authentication.

## What This App Handles

- Passport login UI (`/login`)
- OAuth callback page (`/auth/callback`)
- User dashboard/header showing immutable nickname from session
- Admin dashboard and pages (`/admin`, `/admin/auth-providers`, `/admin/oauth-clients`, `/admin/users`, `/admin/users/:userId`), including user deletion from details page
- Proxy API routes to backend auth/admin OAuth endpoints
- Shared `content` layout for consistent page spacing and container width on non-admin pages

## OAuth Client Secrets in Admin UI

- Client ID is always generated automatically by backend during creation.
- You cannot type client secret manually while creating a client.
- A secret is auto-generated and shown once right after client creation.
- You can rotate secret for an existing client from `/admin/oauth-clients`.
- Secret rotation asks for explicit browser confirmation before the request is sent.
- You can delete an existing client from its card.
- Generated secret is shown once in the UI (masked by default, with copy button) and is not recoverable after page refresh.

## User Deletion in Admin UI

- User deletion action is available on `/admin/users/:userId`.
- Deletion requires explicit browser confirmation.
- Successful deletion redirects back to `/admin/users` and shows a success banner.
- Admin users cannot be deleted.

## Development

From monorepo root:

```bash
pnpm dev:frontend
```

Frontend runs on `http://localhost:1487`.

## Backend Proxy Routes

- `GET|POST /api/auth/**` → backend `/auth/**`
- `GET /api/oauth/authorize` → backend `/oauth/authorize`
- `GET|POST|PATCH|DELETE /api/admin/**` → backend `/admin/**`
- Proxy forwards `cookie`, `origin`, and `referer` headers to keep backend CSRF checks accurate for cookie-authenticated requests.

Security note: auth/admin proxy routes reject path traversal segments (`.` / `..`) before forwarding to backend.

## Redirect-Aware Login Flow

The login page supports optional `redirect` query.

Example:

```text
/login?redirect=/api/oauth/authorize?response_type=code&client_id=test-app-local&redirect_uri=http://localhost:1488/api/auth/callback&state=...
```

Behavior:

- Auth and admin middleware redirect unauthenticated users to `/login?redirect=<fullPath>`.
- Twitch login path forwards `redirect` to backend `/auth/twitch`
- Anonymous login path navigates to `redirect` after session creation
- `/auth/callback` restores session and navigates to `redirect` if provided
- Login screen checks existing session before rendering auth buttons to avoid login flash for authenticated users.

This enables external apps (like local `test-app`) to complete OAuth authorize flow through Passport UI.
