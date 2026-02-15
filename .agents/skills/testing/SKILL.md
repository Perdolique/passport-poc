---
name: testing
description: Unit testing guidelines for passport project. Use when writing tests, creating test files, testing new code, modifying tests, understanding test patterns, ensuring test coverage.
---

# Testing

Unit testing workflow and patterns for Passport backend.

## Stack

- **Framework**: Vitest
- **Environment**: Node

## Commands

```bash
pnpm test:unit         # Run tests in watch mode (workspace)
pnpm test:unit:ci      # Run tests once (workspace, CI mode)
pnpm test:typecheck    # Verify TypeScript across all packages
pnpm lint              # Run workspace lint checks
```

Run commands from the monorepo root.

## Test Layout

Backend tests live in `backend/src/**/__tests__` and use `*.test.ts`.

## Coverage Expectations

- Add tests for new behavior.
- Update existing tests when behavior changes.
- Keep branch-specific behavior explicit (status code, payload, headers, and side effects).

## Current Critical Scenarios

- Admin endpoints must always verify authentication (`401`) and admin role (`403`).
- `/auth/session` must return `nickname` and support both cookie and bearer token session lookup.
- `/auth/login` must reject missing or invalid `redirect` values (open-redirect protection).
- OAuth authorize flow must branch by `Accept` header:
  - API clients (`application/json`) receive `401` with `login_required`.
  - Browser navigation (`text/html`) receives redirect to `/auth/login`.
- OAuth strict mode (`SECURITY_STRICT_OAUTH21=true`) must reject missing `state`/PKCE parameters and reject `plain` PKCE.
- OAuth token authorization-code flow must verify client credentials, code ownership, code expiry, and PKCE requirements.
- OAuth refresh-token flow must reject missing/invalid/revoked/expired refresh tokens, rotate refresh tokens, and detect token-family reuse.
- OAuth userinfo flow must reject invalid/expired access tokens.
- OAuth revoke endpoint must be safe and idempotent.
- CSRF origin middleware must block cross-origin cookie-authenticated `POST/PATCH/DELETE` requests.
- Nickname generation must keep readable format and retry on uniqueness collisions.
- Admin user-management responses must not leak provider secrets/tokens.
- Admin user deletion must reject admin targets (`409`).
- Admin OAuth client management must keep secrets hashed in storage and return plaintext secret only on create/rotate responses.

## Common Patterns

- Use `describe` to group tests by function/module
- Use `it` for individual test cases
- Import from `vitest` explicitly (`describe`, `it`, `expect`, `vi`, `beforeEach`) for consistency with existing tests
- For route tests, build a small Hono app and inject mocked `db`/`env` in middleware
- For browser/API branching, always set explicit `Accept` headers (`application/json` vs `text/html`)
- Assert side effects, not only HTTP status (for example: DB inserts/deletes and cookie headers)

### Common Assertions

- `toHaveLength(n)` - Check string/array length
- `toBe(value)` / `not.toBe(value)` - Strict equality
- `toMatch(/regex/)` - Match regex pattern
- `toBeInstanceOf(Type)` - Check instance type
- `toBeGreaterThan(n)` / `toBeLessThan(n)` - Numeric comparison

## References

- [references/examples.md](references/examples.md) - Project-aligned test snippets
