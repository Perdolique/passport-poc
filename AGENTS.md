# Agent instructions

## Project overview

Authentication service for the Passport project. This is a monorepo containing:

- **backend/** - Cloudflare Workers authentication microservice (Hono + Neon Postgres + Drizzle)
- **frontend/** - Nuxt 4 web application
- **test-app/** - Nuxt 4 OAuth consumer test application

## Technical stack

### Backend

- **Runtime**: Cloudflare Workers
- **Language**: TypeScript (strict mode, ESNext target)
- **Framework**: Hono (lightweight web framework)
- **Database**: Neon PostgreSQL 18
- **ORM**: Drizzle ORM (beta version with relational queries)
- **Auth**: Role-based access control (user/admin roles) and third-party OAuth client support

### Frontend

- **Framework**: Nuxt 4 (Vue 3)
- **Language**: TypeScript
- **Styling**: Modern CSS (native features)

### Shared

- **Package manager**: pnpm (workspace)

## Workflow

1. Before performing any task or even any small action, always check for relevant skills.
2. After backend code changes, always run `pnpm test:unit:ci` to verify all unit tests pass.
3. After any code changes, always run `pnpm test:typecheck` to verify there are no type errors in any package
4. After any code changes, always run `pnpm lint` to check code quality. Do not pass any arguments to the lint command and do not specify any files or directories.
5. After changes to database schema (`backend/src/db/schema.ts`), run `pnpm --filter backend db:generate` to generate migrations.
6. After completing changes, update relevant README files (`README.md`, `backend/README.md`, `frontend/README.md`) and AGENTS files if any relevant information was added or modified.
7. If changes affect project-specific skills (api, database, testing), review and update skill configurations to keep them aligned with the current implementation.
