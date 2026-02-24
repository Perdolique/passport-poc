# Passport Proof of Concept

Authentication microservice for the Passport project. This is a monorepo containing backend, Passport Proof of Concept UI frontend, and a local OAuth consumer test app.

## Project Structure

```text
passport-poc/
├── backend/         # Cloudflare Workers backend (Hono + Neon Postgres + Drizzle)
├── frontend/        # Passport Proof of Concept Nuxt 4 frontend application
└── test-app/        # Nuxt 4 OAuth consumer test application
```

## Quick Start

### Prerequisites

- Node.js 24+
- pnpm
- Cloudflare account (for backend deployment)

### Installation

```bash
pnpm install
```

### Development

Start the backend service:

```bash
pnpm dev:backend
```

Start the frontend application:

```bash
pnpm dev:frontend
```

Start the local OAuth consumer test app:

```bash
pnpm dev:test-app
```

## Backend

Authentication microservice built with Cloudflare Workers.

**Features:**

- 🔐 Anonymous authentication
- 🎮 Twitch OAuth with PKCE support
- 🔗 Account linking
- 🍪 Host-only secure session cookies (`__Host-*`) with migration fallback
- 📦 OAuth2.1-oriented Authorization Server (strict mode via feature flag)
- 🔁 Refresh token rotation with reuse-detection
- 🏷️ Auto-generated user nicknames
- 👑 Admin panel for authentication provider, OAuth client, and user management (including user deletion)

**Tech Stack:** Cloudflare Workers, Hono, Neon Postgres 18, Drizzle ORM

👉 See [backend/README.md](backend/README.md) for detailed API documentation and setup instructions.

## Frontend Application

Modern web application built with Nuxt 4.

**Features:**

- ⚡️ Nuxt 4 (Vue 3)
- 🎨 Modern CSS (native features, no preprocessors)
- 🔐 Authentication integration
- 🎯 Type-safe composables

👉 See [frontend/README.md](frontend/README.md) for frontend-specific documentation.

## Available Commands

### Backend Commands

```bash
pnpm dev:backend              # Start backend dev server (http://localhost:8787)
pnpm --filter backend deploy  # Deploy backend to Cloudflare
pnpm test:unit                # Run backend unit tests (watch mode)
pnpm test:unit:ci             # Run backend unit tests (CI mode)
```

### Workspace

```bash
pnpm test:typecheck   # Run TypeScript type checking (all packages)
pnpm lint             # Run oxlint code quality checks
```

### Database Commands

```bash
pnpm --filter backend db:generate # Generate migrations from schema changes
pnpm --filter backend db:migrate  # Apply migrations
pnpm --filter backend db:studio   # Open Drizzle Studio GUI
```

### Frontend Commands

```bash
pnpm dev:frontend     # Start frontend dev server
```

### Test App Commands

```bash
pnpm dev:test-app     # Start test-app dev server
```

## Local OAuth Loop

1. Start backend and Passport UI:
   - `pnpm dev:backend` (backend)
   - `pnpm dev:frontend` (Passport UI)
2. Create OAuth client in Passport admin (`http://localhost:1487/admin/oauth-clients`):
   - `id`: generated automatically by Passport
   - `redirect URI`: `http://localhost:1488/api/auth/callback`
3. Copy both values shown after client creation: generated `client.id` and `clientSecret`.
4. Start test-app with client ID and secret:
   - `NUXT_PASSPORT_CLIENT_ID=<client-id> NUXT_PASSPORT_CLIENT_SECRET=<generated-secret> pnpm dev:test-app`
5. Open `http://localhost:1488` (or any internal test-app path like `http://localhost:1488/?from=abc`).
6. Click `SIGN IN WITH PASSPORT`.
7. Complete login in Passport UI.
8. You are redirected back to the same test-app path, which then shows `sub`, `nickname`, `is_anonymous`, and `created_at`.

## Environment Variables

Create a `.env` file in the root directory:

```env
# Twitch OAuth
TWITCH_CLIENT_ID=your_twitch_client_id
TWITCH_CLIENT_SECRET=your_twitch_client_secret

# Session Secret
SESSION_SECRET=generate_a_random_32_char_string_here

# Neon PostgreSQL
DATABASE_URL=postgresql://user:password@your-neon-host/your_database?sslmode=require
```

Backend non-secret runtime variables are configured in `backend/wrangler.jsonc`:

```jsonc
"vars": {
  "TWITCH_REDIRECT_URI": "http://localhost:8787/auth/twitch/callback",
  "FRONTEND_URL": "http://localhost:1487",
  "CORS_ALLOWED_ORIGINS": "",
  "SECURITY_STRICT_OAUTH21": "false"
}
```

Sensitive runtime values such as `DATABASE_URL`, `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, and `SESSION_SECRET` are loaded from `.env` in local development and from Worker secrets in production.

See `backend/README.md` and `frontend/README.md` for full configuration details.

## License

Unlicense
