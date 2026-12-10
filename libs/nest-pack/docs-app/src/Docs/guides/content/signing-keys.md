## Keys that rotate themselves

A service's RS256 token signing keys (an identity provider's ID and access tokens, say), kept in its database and rotated on a schedule without downtime:

- A new key is **published** in the JWKS at once and starts **signing** `SigningKeySchedule.LEAD` (20 minutes) later, so every verifier has it before the first token with its `kid` arrives. The very first key signs at once.
- The newest key that signs is **current**; a key **retires** when its successor takes over and stays published for `retentionMs`, then **expires** and its row is deleted.
- A successor is added `LEAD` before the current key has signed for `rotationMs`.
- Private keys are encrypted at rest with an [`AesGcmCipher`](/node-utils/crypto/aes-gcm-cipher) (`@telperion/node-utils/crypto`), bound to their `kid`, so a database dump alone reveals nothing and a key copied into another row does not decrypt.
- Every instance loads the keys at bootstrap (the service does not start without a usable key), every minute and whenever another instance announces a change over Postgres `NOTIFY` on `signing_key_<name>`. Concurrent instances add each generation once (unique `generation`).

```typescript
import { SigningKeyRecord, SigningKeys, SigningKeysModule } from '@telperion/nest-pack/signing-keys';
import { AesGcmCipher } from '@telperion/node-utils/crypto';
import { PgNotifications } from '@telperion/node-utils/pg';

@Module({
  imports: [
    TypeOrmModule.forRoot({ /* … */ entities: [SigningKeyRecord /* , … */] }),
    SigningKeysModule.forRoot({
      imports: [ConfigModule],
      settings: {
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          name: 'idp',
          policy: { rotationMs: SigningKeysModule.rotationMs(process.env), retentionMs: days(2) },
          cipher: new AesGcmCipher(config.getOrThrow('SIGNING_KEY_ENCRYPTION_KEY')),
          legacyKey: SigningKeysModule.legacyKey(process.env),
          connect: PgNotifications.connector(config.getOrThrow('DATABASE_URL')),
        }),
      },
    }),
  ],
})
export class AppModule {}

// Signing and serving the keys
const { kid, privateKey } = await keys.signer();
const token = await new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid }).sign(privateKey);
const jwks = await keys.jwks(); // serve at /.well-known/jwks.json

// Verifying the service's own tokens locally
await jwtVerify(token, keys.verificationKeys);
```

- `retentionMs`: the longest a token signed by a retired key can still be checked against it (its lifetime, or longer where expired tokens still count, like an `id_token_hint`), plus clock skew
- `legacyKey`: the key the service signed with before keys lived in the database; it becomes the first key when the table is empty, so earlier tokens stay valid, and is ignored afterwards. `SigningKeysModule.legacyKey(env)` reads it from `JWT_PRIVATE_KEY` (base64 PKCS#8 PEM) and `JWT_KID`; `SigningKeysModule.rotationMs(env)` reads `SIGNING_KEY_ROTATION` (e.g. `30d`, default 30 days).
- `dataSource`: the name of the TypeORM data source holding the table, when it is not the default one
- `keys.status()` lists every key with its state; `keys.rotate(immediate)` adds a successor now, signing after `LEAD`, or at once with `immediate` (after a leak, say)

## The `signing_key` table

The package ships the entity, not a migration: the service's own migration creates the table, whose names stay fixed so existing databases keep working (Postgres):

```sql
CREATE TABLE signing_key (
  kid          text        PRIMARY KEY,
  generation   integer     NOT NULL UNIQUE,
  private_key  text        NOT NULL, -- PKCS#8 PEM, encrypted: v1.<iv>.<tag>.<ciphertext>
  public_key   jsonb       NOT NULL, -- the JWK as served, kid, alg and use included
  created_at   timestamptz NOT NULL,
  activates_at timestamptz NOT NULL
);
```

## Rotating from the CLI

`signing-keys list` shows the keys and their states; `signing-keys rotate` adds a successor that signs after `LEAD`, `signing-keys rotate --now` one that signs at once. Running instances pick up the change right away.

```typescript
// cli.ts
import { runServiceCli } from '@telperion/nest-pack/cli';
import { SigningKeysCommand } from '@telperion/nest-pack/signing-keys';

void runServiceCli(AppModule, { 'signing-keys': SigningKeysCommand.command });
```

```text
$ node dist/cli.js signing-keys list
idp-2026-12-01-q3mX0v7a  #1  retired 2026-12-31T00:00:00.000Z, published until 2027-01-02T00:00:00.000Z
idp-2026-12-30-Zk81aPq0  #2  current  signs since 2026-12-31T00:00:00.000Z
```

## In unit tests

`TestSigningKeys.start(key?, name?)` gives started `SigningKeys` over an in-memory table for unit tests; `TestSigningKeys.pem(kid?)` a new RSA key, e.g. to sign tokens a service did not issue. Call `onApplicationShutdown()` when done.

```typescript
import { TestSigningKeys } from '@telperion/nest-pack/signing-keys/testing';

const keys = await TestSigningKeys.start();
```
