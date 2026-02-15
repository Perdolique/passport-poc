# Queries

Common query patterns used in Passport backend.

## Driver split (important)

- Use `dbHttp` (`neon-http`) for regular CRUD queries.
- Use `dbWs` (`neon-serverless` WebSocket) only for interactive `transaction(...)` flows.

## Provider availability check

```ts
const provider = await dbHttp.query.authProviders.findFirst({
  where: { id: providerId },
})

const isActive = provider?.isActive ?? false
```

## Session creation (store hash only, DB-generated UUID)

```ts
const insertedSessions = await dbHttp.insert(sessions).values({
  tokenHash,
  userId,
  expiresAt,
}).returning({
  id: sessions.id,
})
```

## Session validation with user relation

```ts
const session = await dbHttp.query.sessions.findFirst({
  where: { tokenHash },
  with: {
    user: {
      with: {
        oauthAccounts: {
          where: { providerId: 'twitch' },
        },
      },
    },
  },
})
```

If expired, delete immediately:

```ts
await dbHttp.delete(sessions).where(eq(sessions.id, session.id))
```

## OAuth account login/link pattern

Find existing provider link by composite key:

```ts
const existingAccount = await dbHttp.query.oauthAccounts.findFirst({
  where: {
    providerId: accountData.providerId,
    providerUserId: accountData.providerUserId,
  },
})
```

If account does not exist, create user + oauth account in `dbWs.transaction(...)`.

## Admin user list/search

Recent users:

```ts
await dbHttp
  .select({
    id: users.id,
    nickname: users.nickname,
    role: users.role,
    createdAt: users.createdAt,
  })
  .from(users)
  .orderBy(desc(users.createdAt), desc(users.id))
  .limit(10)
```

Case-insensitive nickname search on Postgres:

```ts
await dbHttp
  .select({
    id: users.id,
    nickname: users.nickname,
    role: users.role,
    createdAt: users.createdAt,
  })
  .from(users)
  .where(ilike(users.nickname, `%${normalizedQuery}%`))
  .orderBy(desc(users.createdAt), desc(users.id))
  .limit(10)
```

## OAuth2 authorization code flow

Store only hashed authorization codes:

```ts
await dbHttp.insert(authorizationCodes).values({
  codeHash,
  clientId,
  userId,
  redirectUri,
  scope: scope ?? null,
  codeChallenge: codeChallenge ?? null,
  codeChallengeMethod: codeChallengeMethod ?? null,
  expiresAt,
})
```

Delete code after use:

```ts
await dbHttp.delete(authorizationCodes).where(eq(authorizationCodes.id, authCode.id))
```

## OAuth2 access/refresh tokens

Tokens are stored as hashes:

- `access_tokens.token_hash`
- `refresh_tokens.token_hash`

Refresh flow:

1. Find refresh token by hash using `dbHttp`.
2. Ensure token belongs to requesting client.
3. If token is revoked, revoke family and invalidate client/user access tokens.
4. Rotate tokens inside `dbWs.transaction(...)`.

## OAuth client redirect URIs

`oauth_clients.redirect_uris` is stored as serialized JSON (`TEXT`):

- serialize on write (`JSON.stringify(redirectUris)`)
- parse/validate on read (`JSON.parse(...)` + valibot schema)

## Anonymous status derivation

Do not query `users.is_anonymous` (column does not exist):

```ts
const isAnonymous = !user.oauthAccounts || user.oauthAccounts.length === 0
```
