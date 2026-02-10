# Queries

Common query patterns used in Passport backend.

## Provider Availability Check

Used before starting auth flows (anonymous, Twitch, etc.).

```ts
const provider = await db.query.authProviders.findFirst({
  where: { id: providerId },
})

const isActive = provider?.isActive ?? false
```

## Session Creation (Store Hash Only)

Never store plaintext session token.

```ts
await db.insert(sessions).values({
  id: sessionId,
  tokenHash,
  userId,
  expiresAt,
})
```

## Session Validation With User Relation

Load user and linked OAuth accounts in one query.

```ts
const session = await db.query.sessions.findFirst({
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

If expired, delete it immediately:

```ts
await db.delete(sessions).where(eq(sessions.id, session.id))
```

## OAuth Account Link/Login Pattern

Use composite key (`provider_id`, `provider_user_id`) to detect existing external account.

```ts
const existingAccount = await db.query.oauthAccounts.findFirst({
  where: {
    providerId: accountData.providerId,
    providerUserId: accountData.providerUserId,
  },
})
```

Then:

- update tokens when account already exists
- insert new `oauth_accounts` row when no link exists

## Admin User List / Search

Recent users:

```ts
await db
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

Nickname search:

```ts
await db
  .select({
    id: users.id,
    nickname: users.nickname,
    role: users.role,
    createdAt: users.createdAt,
  })
  .from(users)
  .where(like(users.nickname, `%${normalizedQuery}%`))
  .orderBy(desc(users.createdAt), desc(users.id))
  .limit(10)
```

## OAuth2 Authorization Code Flow

Store only hashed authorization codes and delete code after use.

```ts
await db.insert(authorizationCodes).values({
  id: generateId(),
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

```ts
await db.delete(authorizationCodes).where(eq(authorizationCodes.id, authCode.id))
```

## OAuth2 Access/Refresh Tokens

Tokens are stored as hashes in both tables:

- `access_tokens.token_hash`
- `refresh_tokens.token_hash`

Refresh flow pattern:

1. Find refresh token by hash.
2. Ensure `storedToken.clientId` matches requesting client.
3. Delete expired refresh token.
4. Insert a new access token row.

## OAuth Client Redirect URIs

`oauth_clients.redirect_uris` is stored as serialized JSON (`TEXT`).

- serialize when writing (`JSON.stringify(redirectUris)`)
- parse and validate when reading (`JSON.parse(...)` + schema validation)

## Anonymous Status Derivation

Do not query `users.is_anonymous` (column does not exist).
Anonymous status is derived from relation data:

```ts
const isAnonymous = !user.oauthAccounts || user.oauthAccounts.length === 0
```
