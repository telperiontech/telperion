# @telperion/node-utils
Utility functions for Node.js development

[![npm](https://img.shields.io/npm/v/@telperion/node-utils.svg)](https://www.npmjs.com/package/@telperion/node-utils)
[![npm](https://img.shields.io/npm/dm/@telperion/node-utils.svg)](https://www.npmjs.com/package/@telperion/node-utils)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=node-utils)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=node-utils)
[![npm](https://img.shields.io/npm/l/@telperion/node-utils.svg)](https://github.com/telperiontech/telperion/blob/main/LICENSE)

> Formerly published as `@thalesrc/node-utils`. Replace the dependency and imports: the API is the same.

**Documentation:** [open-source.telperion.tr/node-utils](https://open-source.telperion.tr/node-utils)

## Installation
* npm: `npm install @telperion/node-utils --save`
* yarn: `yarn add @telperion/node-utils`
* pnpm: `pnpm i -S @telperion/node-utils`

## Entry points

| Import path | Contents | Extra requirements |
| --- | --- | --- |
| `@telperion/node-utils` | `ensureDirectory`, `writeFileAtomic`, `AesGcmCipher`, `HmacSeal`, `deriveKey`, `PhcPasswordHasher`, `PhcString`, `ScryptParamsPasswordFormat`, `ScryptPasswordHasher`, `sha256`, `randomToken`, `issueToken`, `pkceChallenge`, `safeEqual`, `defineEnv`, `EnvField`, `IdentityAllowlist`, `parseTrustProxy`, `substituteEnv`, `signWebhook`, `verifyWebhook`, `generateWebhookSecret`, `WebhookVerificationError` | |
| `@telperion/node-utils/ensure-directory` | `ensureDirectory` | |
| `@telperion/node-utils/write-file-atomic` | `writeFileAtomic`, type `WriteFileAtomicOptions` | |
| `@telperion/node-utils/crypto` | `AesGcmCipher`, `HmacSeal`, `deriveKey`, `PhcPasswordHasher`, `PhcString`, `ScryptParamsPasswordFormat`, `ScryptPasswordHasher`, `sha256`, `randomToken`, `issueToken`, `pkceChallenge`, `safeEqual`, types `IssuedToken`, `LegacyPasswordFormat`, `PasswordNormalization`, `PasswordHashExport` | `@node-rs/argon2` 2 for Argon2 and `bcryptjs` 3 for bcrypt in `PhcPasswordHasher` (optional peer dependencies, loaded on first use) |
| `@telperion/node-utils/webhooks` | `signWebhook`, `verifyWebhook`, `generateWebhookSecret`, `webhookSecretKey`, `webhookSignature`, `WebhookVerificationError`, types `WebhookHeaders`, `WebhookBody`, `WebhookSecrets`, `VerifiedWebhook`, `WebhookVerificationFailure` | |
| `@telperion/node-utils/oidc` | `OidcRelyingParty`, `OidcIdTokenVerifier`, `ClientSecretJwt`, types `OidcRelyingPartyOptions`, `OidcIdTokenVerifierOptions`, `OidcNonceUse`, `OidcClientSecret`, `OidcControlledAuthorizationParam`, `ClientSecretJwtOptions`, `ClaimMapping`, `OidcIdentity`, `OidcProfile`, `OidcRequest`, `OidcSignIn`, `OidcRefresh`, `OidcLogger` | `jose` 6, `rxjs` 7 (optional peer dependencies) |
| `@telperion/node-utils/env` | `defineEnv`, `EnvField`, `EnvFieldError`, `IdentityAllowlist`, `parseTrustProxy`, `substituteEnv`, `EnvValidationError`, types `EnvOf`, `TypedEnv` | |
| `@telperion/node-utils/net` | `isPublicAddress`, `resolvePublic`, `publicOnlyConnector`, `HostAllowlist`, `NonPublicAddressError` | `undici` 6 or 7 for `publicOnlyConnector` (optional peer dependency) |
| `@telperion/node-utils/promtext` | `family`, `summary`, `histogram`, `processFamilies`, `processStats`, `header`, `sample`, `labels`, `quote`, `escapeHelp`, `formatValue`, `CONTENT_TYPE`, `PromtextNameError` | |
| `@telperion/node-utils/license` | `LicenseKey`, `LicenseWatch`, `LicenseVendor`, `LicenseError`, types `LicenseTerms`, `LicenseVerifyOptions`, `LicenseKeyPair`, `LicenseProblem`, `LicenseStatus`, `LicenseStatusOptions`, `LicenseWatchOptions`, `LicenseIssue` | `rxjs` 7 (optional peer dependency) |
| `@telperion/node-utils/event-loop` | `eventLoopDelay` | `rxjs` 7 (optional peer dependency) |
| `@telperion/node-utils/child-process` | `spawnLines`, `runProcess`, `ProcessExitError`, `ProcessTree`, types `ProcessLine`, `ProcessOutput`, `SpawnLinesOptions` | `rxjs` 7 (optional peer dependency) |
| `@telperion/node-utils/dev-containers` | `DevContainers`, `DevContainersError`, types `DevContainersInfo`, `DevContainersEndpoint`, `DevContainersApp`, `DevContainersItem`, `DevContainersPort`, `DevContainersExecOptions` | Docker, and a project with dev-containers 0.5 or later |
| `@telperion/node-utils/signals` | `interrupted` | `rxjs` 7 (optional peer dependency) |
| `@telperion/node-utils/watch` | `watchFiles`, type `WatchFilesOptions` | `rxjs` 7 and `glob-watcher` 6 (optional peer dependencies) |
| `@telperion/node-utils/terminal` | `terminalSymbols`, `supportsUnicode`, `UNICODE_SYMBOLS`, `ASCII_SYMBOLS`, types `TerminalSymbols`, `TerminalEnvironment` | |
| `@telperion/node-utils/stdio` | `flushStdio` | |
| `@telperion/node-utils/sitemap` | `writeSitemap`, `sitemapXml`, `robotsTxt`, `prerenderedRoutes`, `matchesRoute` | |
| `@telperion/node-utils/mail` | `MailSender`, `Smtp`, types `Mail`, `MailAddress`, `MailAttachment`, `MailSettings`, `MailOutcome` | `nodemailer` 6 or later (optional peer dependency) |
| `@telperion/node-utils/markdown` | `renderMarkdown`, `renderMarkdownFiles`, `markdownModule`, `writeMarkdownModule`, types `RenderedMarkdown`, `RenderMarkdownOptions`, `MarkdownModuleOptions`, `WriteMarkdownModuleOptions`, `WrittenMarkdownModule` | `marked` 16 or later (optional peer dependency) |
| `@telperion/node-utils/pg` | `PgNotifications`, `PgAdvisoryLocks`, `PgErrors`, `PgPredicates`, `PgSql`, `PgOutboxWatermark`, `PgRelay`, `pgRows`, `pgIdentifier`, types `PgStatement`, `PgErrorFields`, `PgQueryable`, `PgName` | `pg` 8 and `rxjs` 7 (optional peer dependencies) |
| `@telperion/node-utils/redis` | `RedisPubSub`, `RedisLeaseHash`, `RedisScript`, types `LeaseEntry`, `RedisLeaseHashOptions`, `RedisScriptClient` | `ioredis` 5, and `rxjs` 7 for `RedisPubSub` (optional peer dependencies) |
| `@telperion/node-utils/testing/browser` | `ChromeSession`, `PageProblems`, type `PageProblem` | `puppeteer-core` 26 and `rxjs` 7 (optional peer dependencies), an installed Chrome |
| `@telperion/node-utils/testing/http` | `HttpSession`, `EventStream` | `rxjs` 7 and `@telperion/sse` 1 for `EventStream` (optional peer dependencies) |
| `@telperion/node-utils/testing/webhooks` | `WebhookReceiver`, `ReceivedWebhook` | `rxjs` 7 (optional peer dependency) |
| `@telperion/node-utils/testing/oidc` | `TestOidcProvider`, types `TestOidcAccount`, `TestOidcProviderOptions` | `jose` 6 (optional peer dependency) |
| `@telperion/node-utils/testing/pg` | `TestDatabase`, `freePort`, `PgOverlaps` | `@electric-sql/pglite` 0.6 and `@electric-sql/pglite-socket` 0.3, or `pg` 8 for an external server (optional peer dependencies, loaded on first use) |
| `@telperion/node-utils/testing/mail` | `MemoryMailTransport` | works with `nodemailer` 6 or later, without importing it |
| `@telperion/node-utils/testing/static-site` | `StaticSite` | |
| `@telperion/node-utils/testing/typeorm` | `MemoryRepository`, `MemoryDataSource` | `typeorm` 0.3 or 1.x (optional peer dependency) |

The root entry point does not include `child-process`, `dev-containers`, `signals`, `watch`, `terminal`, `stdio`, `license`, `event-loop`, `net`, `oidc`, `mail`, `markdown`, `pg`, `redis` and `testing/*`, so projects without their peer dependencies are not affected.

## File System

### Ensure Directory
Creates a directory (and its parents) unless it exists

```typescript
import { ensureDirectory } from '@telperion/node-utils';

await ensureDirectory('dist/assets/icons');
```

Also available on the command line:

```bash
npx nu ensure-dir dist/assets/icons
```

### Write File Atomic
Writes a file at once: readers see the old content or the new, never a part of it. The content goes into a temporary file next to the target, which is then renamed over it. Parent directories are created.

```typescript
import { writeFileAtomic } from '@telperion/node-utils/write-file-atomic';

await writeFileAtomic('/data/keys.json', JSON.stringify(keys), { mode: 0o600 });
```

- When it fails, the old file stays as it was and the temporary file is removed. A process killed meanwhile can leave `<path>.<uuid>.tmp` behind.
- The target is replaced, not changed: it gets the permissions of `mode` (`0o666` less the umask by default), and a symbolic link becomes a file.
- The content is not flushed to the disk (`fsync`), so a power cut can still lose it.
- On Windows, replacing a file that another program holds open can fail.

## Environment

### Define Env
Validates environment variables at startup and fails fast on missing or weak ones. `defineEnv(rules)` returns a validator that checks every rule, throws one `EnvValidationError` listing all problems (`error.problems`), and returns the environment when it is valid (unchanged, unless it has [typed fields](#typed-fields)). Its signature fits NestJS `ConfigModule.forRoot({ validate })`.

```typescript
import { defineEnv } from '@telperion/node-utils/env';

const validateEnv = defineEnv({
  required: ['JWT_SECRET', 'DB_HOST'],
  production: {
    required: ['TOKEN_ENCRYPTION_KEY'],
    secrets: {
      JWT_SECRET: { minLength: 32, placeholders: ['change-me-in-production'], distinctFrom: ['ADMIN_JWT_SECRET'] },
    },
  },
});

ConfigModule.forRoot({ validate: validateEnv }); // NestJS
validateEnv(process.env); // anywhere else
```

```text
EnvValidationError: Invalid environment variables:
- DB_HOST is required
- JWT_SECRET must be at least 32 characters
```

- `required`: variables that must be set. Unset, empty and whitespace-only values count as missing
- `secrets`: checks of a secret, applied when it is set (list it in `required` too to require it): `minLength`, `placeholders` (refused values such as `'change-me'`) and `distinctFrom` (other variables it must not equal, e.g. another service's secret)
- `production`: more `required` and `secrets` rules, applied on top of the others when `NODE_ENV` is exactly `'production'`
- Values are compared trimmed. Messages name variables, never their values, so the error can be logged

#### Typed fields
`fields` turn variables into the values the app uses. The validator then returns a copy in which each field holds what its parser returned (without `fields` the environment is returned unchanged, as before). A value a parser can't read is one more problem in the same `EnvValidationError`.

```typescript
import { defineEnv, EnvField, type EnvOf, parseTrustProxy } from '@telperion/node-utils/env';

export const validateEnv = defineEnv({
  required: ['JWT_SECRET', 'DB_HOST'],
  production: { required: ['TOKEN_ENCRYPTION_KEY'] },
  fields: {
    PORT: EnvField.number(3000),
    DB_PORT: EnvField.number(5432),
    DB_SSL: EnvField.boolean(false),
    CORS_ORIGIN: EnvField.list(),
    REDIS_HOST: EnvField.string('localhost'),
    TRUST_PROXY: parseTrustProxy,
  },
});

export type Env = EnvOf<typeof validateEnv>;
// { JWT_SECRET: string; DB_HOST: string; TOKEN_ENCRYPTION_KEY?: string; PORT: number; DB_PORT: number;
//   DB_SSL: boolean; CORS_ORIGIN: string[]; REDIS_HOST: string; TRUST_PROXY: boolean | number | string | undefined }

ConfigModule.forRoot({ validate: validateEnv });

constructor(config: ConfigService<Env, true>) {
  config.get('DB_PORT', { infer: true }); // number
}

const env = validateEnv(process.env); // outside NestJS: env.CORS_ORIGIN is string[]
```

| Parser | Reads | Unset without fallback | Problem |
| --- | --- | --- | --- |
| `EnvField.string(fallback?)` | the text | `undefined` | |
| `EnvField.number(fallback?)` | a finite number: `5432`, `0.5`, `1e3` | `undefined` | `must be a number` |
| `EnvField.boolean(fallback?)` | `true`/`false` in any case, `1`/`0` | `undefined` | `must be true or false` |
| `EnvField.url(fallback?)` | an `http` or `https` address, without trailing slashes: `https://api.example.com/` is `https://api.example.com` | `undefined` | `must be an http or https URL` |
| `EnvField.list(fallback = [])` | comma-separated items, trimmed, empty ones dropped | `[]` | |
| `EnvField.hosts(fallback = [])` | comma-separated hosts, IP addresses or `*.<domain>` wildcards, as a [`HostAllowlist`](#host-allowlist) | an empty list, which admits every host | `must be a comma-separated list of hosts, IP addresses or *.<domain> wildcards` |
| `EnvField.identities(fallback = [])` | comma-separated emails or `<issuer URL>\|<subject>` identities, as an [`IdentityAllowlist`](#identity-allowlist) | an empty list | `must be a comma-separated list of emails or <issuer URL>\|<subject> identities` |

- Any `(value: string | undefined) => T` function is a parser. It gets the trimmed value, or `undefined` when the variable is unset, empty or whitespace only. To report a value it can't read, it throws `new EnvFieldError('must be …')`, reported as `'<NAME> must be …'`; any other error is reported as `'<NAME> is invalid'`, so a value in an error message never reaches the log
- Types are derived from the rules when they are written inline in the `defineEnv` call: `required` variables are `string`, variables only required in production or only checked as `secrets` are optional `string`s, fields have their parser's type, without `undefined` when they are `required` too. Rules kept in a variable typed `EnvRules` give no names
- Variables the rules don't name keep their type in the result

### Parse Trust Proxy
Reads a `TRUST_PROXY` variable as the value of Express' `trust proxy` setting: unset or blank → `undefined` (keep Express' default), `'true'`/`'false'` → boolean, digits → number of hops, anything else → the trimmed text (`'loopback, uniquelocal'`, a list of subnets). It is a parser, so it can be a field of `defineEnv`.

```typescript
import { parseTrustProxy } from '@telperion/node-utils/env';

const trustProxy = parseTrustProxy(process.env['TRUST_PROXY']); // or env.TRUST_PROXY with the field above

if (trustProxy !== undefined) {
  app.set('trust proxy', trustProxy);
}
```

### Identity Allowlist
`EnvField.identities()` reads a list of people from one variable (e.g. the administrators of an instance): comma-separated emails or OpenID Connect identities written as `<issuer URL>|<subject>`. It returns an `IdentityAllowlist` whose `includes({ email, issuer, subject })` matches emails case-insensitively and identities exactly; any field may be missing or `null`. An identity is the stronger form: an email is only as trustworthy as the provider that asserts it, while issuer and subject name one account of one provider. An entry that is neither makes the variable invalid, and the message never contains it.

```typescript
import { defineEnv, EnvField } from '@telperion/node-utils/env';

const env = defineEnv({ fields: { ADMINS: EnvField.identities() } })(process.env);
// ADMINS=ops@example.com, https://idp.example.com|248289761001

env.ADMINS.includes({ email: 'Ops@Example.com' }); // true
env.ADMINS.includes({ email: 'dev@example.com', issuer: 'https://idp.example.com', subject: '248289761001' }); // true
env.ADMINS.size; // 2; 0 when the variable is unset
```

`IdentityAllowlist.from(entries)` builds one from a list without the environment.

### Substitute Env
Replaces `${NAME}` references in every string of a parsed configuration (e.g. YAML) with environment variables. It works on the parsed value, so comments are ignored and a value can't change the structure. Only `${NAME}` is recognized: bcrypt hashes like `$2b$10$...` are untouched. Unset or empty variables throw one `EnvValidationError` that names each of them, never a value.

```typescript
import { substituteEnv } from '@telperion/node-utils/env';
import { parse } from 'yaml';

const config = substituteEnv(parse(await readFile('config.yaml', 'utf8'))); // secret: ${WEB_CLIENT_SECRET}
```

Arrays and plain objects are walked; other values (numbers, `null`, class instances) are kept as they are. The second parameter is the environment (default `process.env`).

## Crypto

Signing with HMAC-SHA256 runs everywhere, so it lives in `@telperion/js-utils/crypto` (`hmacSha256`).

### AES-GCM Cipher
Encrypts strings with AES-256-GCM, e.g. secrets stored at rest (refresh tokens, API keys), so a database dump alone does not reveal them.

Output format: `v1.<iv>.<tag>.<ciphertext>`, each part base64url (12-byte random IV, 16-byte auth tag). The format is stable: values encrypted by any version decrypt with later versions.

```typescript
import { AesGcmCipher } from '@telperion/node-utils/crypto';

// Key: 32 bytes as base64url, e.g. from `AesGcmCipher.generateKey().toString('base64url')`
const cipher = new AesGcmCipher(AesGcmCipher.keyFromBase64Url(process.env.TOKEN_ENCRYPTION_KEY!));

const stored = cipher.encrypt(refreshToken);
const token = cipher.decrypt(stored);
```

**Key rotation**: pass several keys. `encrypt` uses the first one, `decrypt` tries each in order, so values encrypted with the old key keep working.

```typescript
const cipher = new AesGcmCipher([newKey, oldKey]);
```

**Associated data**: bind a value to context, such as the row it belongs to, without storing that context in the value. Decrypting needs the same associated data, so a value copied to another row fails to decrypt.

```typescript
const stored = cipher.encrypt(refreshToken, user.id);

cipher.decrypt(stored, user.id);
```

**Errors**: `decrypt` throws `AesGcmCipher.DecryptionError` when it can't return the plain text. Its `reason` is `'format'` (not a `v1.` value) or `'authentication'` (wrong key, other associated data, or altered). Invalid keys throw a `RangeError`.

```typescript
try {
  cipher.decrypt(value);
} catch (error) {
  if (error instanceof AesGcmCipher.DecryptionError && error.reason === 'authentication') {
    // wrong key or tampered value
  }
}
```

### Derive Key
Derives an independent key per purpose from one random secret, with HKDF-SHA256 (`purpose` is the HKDF `info`). The same secret and purpose always give the same key. Not for passwords: use `ScryptPasswordHasher` for those.

```typescript
import { AesGcmCipher, deriveKey, HmacSeal } from '@telperion/node-utils/crypto';

const seal = new HmacSeal(deriveKey(process.env.APP_SECRET!, 'myapp pending-authorization'));
const cipher = new AesGcmCipher(deriveKey(process.env.APP_SECRET!, 'myapp refresh-token'));
```

`deriveKey(secret, purpose, { length = 32, salt? }): Buffer`

### HMAC Seal
Signs JSON values with HMAC-SHA256 so they can pass through untrusted hands (a cookie, a form field) and come back unaltered. **The value is signed, not encrypted: anyone can read it.** Encrypt secrets with `AesGcmCipher` instead.

Format: `base64url(json).base64url(hmac)`; the JSON holds the value and its expiry (`{ "v": value, "exp": seconds }`).

```typescript
import { deriveKey, HmacSeal } from '@telperion/node-utils/crypto';
import { minutes } from '@telperion/js-utils/time';

const seal = new HmacSeal(deriveKey(process.env.APP_SECRET!, 'myapp pending-authorization'));

const sealed = seal.seal({ clientId, redirectUri, state }, { expiresIn: minutes(10) });
const pending = seal.open<PendingAuthorization>(request.cookies.pending); // null when missing, altered, expired or signed with another key
```

- Keys are at least 32 bytes (`RangeError` otherwise). Pass several to rotate: `seal` uses the first, `open` accepts each
- `open` checks the signature in constant time (`safeEqual`) and the expiry; it never throws

### Scrypt Password Hasher
Hashes passwords with scrypt and verifies them in constant time.

Stored format: `scrypt$<salt>$<hash>`, both base64 (16-byte random salt, 64-byte key, Node's default scrypt cost N = 16384, r = 8, p = 1). The format is stable: hashes written by any version verify with later versions. `verify` derives a key as long as the stored hash and returns `false` for a wrong password or a malformed hash.

```typescript
import { ScryptPasswordHasher } from '@telperion/node-utils/crypto';

const hasher = new ScryptPasswordHasher();

const stored = await hasher.hash(password);

if (!(await hasher.verify(presented, user.passwordHash))) {
  throw new UnauthorizedException();
}
```

### PHC Password Hasher
Hashes passwords with **Argon2id** as [PHC strings](https://github.com/P-H-C/phc-string-format/blob/master/phc-sf-spec.md), the portable format every Argon2 library reads, and verifies the standard hashes other systems export, so accounts can move in and out with their passwords.

- New hashes: `$argon2id$v=19$m=65536,t=3,p=4$<salt>$<hash>` (RFC 9106's second recommendation: 64 MiB, 3 passes, 4 lanes; 16-byte salt, 32-byte hash, base64 without padding). Set the cost with `argon2: { memoryCost, timeCost, parallelism }`.
- Verifies PHC Argon2 (`argon2id`, `argon2i`, `argon2d`), PHC scrypt (`$scrypt$ln=…,r=…,p=…$…`, as passlib writes it) and bcrypt (`$2a$`, `$2b$`, `$2y$`), in constant time, plus the legacy formats it is given. A hash in no known format, or with parameters it can't use, verifies as `false`.
- `needsRehash(stored)` is `true` for everything that is not Argon2id (v=19) with the current cost; `verifyAndRehash(password, stored)` verifies and, when the password matches such a hash, hashes it anew: store `rehashed` when it is set.
- Passwords are normalized with NFKC before hashing (`normalization`: `NFC`, `NFD`, `NFKC`, `NFKD` or `none`); legacy formats declare their own.
- `export(stored)` gives any stored hash in a standard notation, with its format and the normalization a verifier must apply: legacy formats become their PHC equivalent.

```typescript
import { PhcPasswordHasher, ScryptParamsPasswordFormat, ScryptPasswordHasher } from '@telperion/node-utils/crypto';

const hasher = new PhcPasswordHasher({ legacy: [new ScryptParamsPasswordFormat(), ScryptPasswordHasher.format] });

const stored = await hasher.hash(password);

const { valid, rehashed } = await hasher.verifyAndRehash(presented, user.passwordHash);
if (!valid) {
  throw new UnauthorizedException();
}
if (rehashed) {
  await users.update(user.id, { passwordHash: rehashed });
}

hasher.export(user.passwordHash);
// { hash: '$scrypt$ln=15,r=8,p=1$…$…', format: 'scrypt-params', normalization: 'NFKC' }
```

Argon2 runs on [`@node-rs/argon2`](https://github.com/napi-rs/node-rs/tree/main/packages/argon2) (Node's own `crypto.argon2` arrives only in Node 24.7) and bcrypt on [`bcryptjs`](https://github.com/dcodeIO/bcrypt.js) (pure JavaScript, no native build; bcrypt hashes are only verified, never written). Both are optional peer dependencies, loaded on first use, so the rest of the crypto entry point works without them.

#### Legacy formats
A legacy format reads hashes an application wrote in its own notation of a standard algorithm and translates them to the standard one, which is then verified and exported. Two come with the package:

| Format | Stored as | Normalization |
| --- | --- | --- |
| `new ScryptParamsPasswordFormat()` | `scrypt$<N>$<r>$<p>$<salt>$<hash>`, base64url | `NFKC` (pass another to the constructor) |
| `ScryptPasswordHasher.format` | `scrypt$<salt>$<hash>`, base64, N = 16384, r = 8, p = 1 ([Scrypt Password Hasher](#scrypt-password-hasher)) | `none` |

Others implement `LegacyPasswordFormat`: `name`, `normalization`, `matches(stored)` and `toStandard(stored)`, which returns a PHC string (or a bcrypt hash).

### PHC String
`PhcString.parse(text)` splits a PHC string into `{ id, version, params, salt, hash }` (`undefined` for anything else, or a string without salt and hash); `PhcString.format(phc)` writes one, salt and hash in base64 without padding.

```typescript
import { PhcString } from '@telperion/node-utils/crypto';

PhcString.parse('$scrypt$ln=15,r=8,p=1$c2FsdA$aGFzaA');
// { id: 'scrypt', params: { ln: '15', r: '8', p: '1' }, salt: <Buffer>, hash: <Buffer> }
```

### SHA-256
Hashes text (as UTF-8) or bytes with SHA-256. Returns the 32-byte `Buffer`, or a string when you pass an encoding: `'hex'`, `'base64'` or `'base64url'` (no padding).

Typical use: store only the hash of an opaque token (refresh token, session id, authorization code) and look tokens up by hashing what the client sends. This is for high-entropy tokens, not passwords: hash passwords with a slow function such as scrypt (`ScryptPasswordHasher`) or argon2.

```typescript
import { sha256 } from '@telperion/node-utils/crypto';

sha256('abc'); // <Buffer ba 78 16 bf ...> (32 bytes)
sha256('abc', 'hex'); // 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'

await tokens.save({ hash: sha256(refreshToken, 'hex'), userId });
await tokens.findOneBy({ hash: sha256(presentedToken, 'hex') });
```

### Random Token
Creates an unguessable token from cryptographically secure random bytes, as base64url without padding. Use it for refresh tokens, session cookies, authorization codes, OAuth/OIDC `state` and `nonce`, and PKCE code verifiers.

The default of 32 bytes gives 256 bits of entropy (43 characters). The byte count must be a positive integer, otherwise it throws a `RangeError`.

```typescript
import { randomToken } from '@telperion/node-utils/crypto';

randomToken(); // 32 bytes, 43 characters
randomToken(48); // 48 bytes, 64 characters
```

### Issue Token
Issues an API token (a personal access token, an API key, an npm token) the way it should be kept: the token goes to its owner once, and only its hash and its recognizable start are stored. It is a [random token](#random-token) with 256 bits of entropy behind a prefix that says whose it is, also to secret scanners.

```typescript
import { issueToken, sha256 } from '@telperion/node-utils/crypto';

const { token, hash, prefix } = issueToken('acme_');
await tokens.save({ hash, prefix, name: 'CI', userId }); // prefix: 'acme_q3mX', for lists
return { token }; // 'acme_q3mX0v7...', shown once

// later, with what the client sends
await tokens.findOneBy({ hash: sha256(presented, 'hex') });
```

- `token`: the prefix and a `randomToken()` (43 characters)
- `hash`: the token's SHA-256 as hex, to store and to find the token by
- `prefix`: the given prefix and the first four random characters

### PKCE Challenge
Derives the PKCE `S256` code challenge from a code verifier (RFC 7636): the base64url SHA-256 of the verifier. The verifier must be 43 to 128 characters from `A-Z a-z 0-9 - . _ ~`, which `randomToken(32)` to `randomToken(96)` produce; `pkceChallenge` does not validate it.

```typescript
import { pkceChallenge, randomToken, safeEqual } from '@telperion/node-utils/crypto';

// Client
const verifier = randomToken();
const challenge = pkceChallenge(verifier); // send with code_challenge_method=S256

// Authorization server, on the token request
const valid = safeEqual(pkceChallenge(body.code_verifier), code.challenge);
```

### Safe Equal
Compares two secrets (strings as UTF-8, or bytes) in constant time without revealing their lengths. Both values are hashed with SHA-256 first and the digests are compared with `timingSafeEqual`, so a length mismatch doesn't return early. Use it for client secrets, PKCE checks, API keys and signatures.

```typescript
import { safeEqual } from '@telperion/node-utils/crypto';

if (!safeEqual(presentedSecret, client.clientSecret)) {
  throw new UnauthorizedException();
}
```

## Webhooks

### Standard Webhooks
Signs and verifies webhooks as the [Standard Webhooks](https://www.standardwebhooks.com/) specification defines them, so receivers can use this package or any Standard Webhooks library:

- the `webhook-id`, `webhook-timestamp` (seconds) and `webhook-signature` headers
- the signature is HMAC-SHA256 of `<id>.<timestamp>.<body>`, sent as `v1,<base64>`; several signatures are separated by spaces
- secrets are `whsec_` and the HMAC key in base64; the prefix is optional when verifying
- the timestamp must be within a tolerance (default 5 minutes) of now, either way, against replays
- signatures are compared in constant time with `safeEqual`

Pass several secrets to rotate without downtime: the sender signs with the new and the previous secret, and a receiver accepts a match with any of the secrets it knows.

```typescript
import { generateWebhookSecret, signWebhook } from '@telperion/node-utils/webhooks';

// Sender: one secret per receiver, shown once and stored encrypted
const secret = generateWebhookSecret(); // 'whsec_…' (32 random bytes)

const body = JSON.stringify({ type: 'subscription.updated', data });
const headers = signWebhook({ id: delivery.id, body, secrets: [receiver.secret, receiver.previousSecret] });
await fetch(receiver.url, { method: 'POST', body, headers: { ...headers, 'content-type': 'application/json' } });
```

```typescript
import { verifyWebhook, WebhookVerificationError } from '@telperion/node-utils/webhooks';

// Receiver: verify the raw body exactly as it arrived, then parse it
try {
  const { id } = verifyWebhook({ headers: request.headers, body: request.rawBody, secrets: config.webhookSecret });
  // skip the message if `id` was handled before
} catch (error) {
  if (error instanceof WebhookVerificationError) throw new UnauthorizedException(error.reason);
  throw error;
}
```

`id` defaults to `msg_` and random characters; keep the same id when you retry a message. `verifyWebhook` takes Node's or Express' `request.headers` or a fetch `Headers`, and throws a `WebhookVerificationError` whose `reason` is `missing-header`, `invalid-timestamp`, `timestamp-out-of-range` or `no-matching-signature`.

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License Keys

### License Key
Offline license keys: `base64url(payload).base64url(signature)`, the payload being JSON and the signature Ed25519 over its bytes. The app verifies them with public keys only, so no license server is needed. Requires `rxjs` (7) for `recheck`.

The payload always has `validUntil` and `issuedAt` in seconds since the epoch (like JWT `exp` / `iat`); the rest is yours, read by the `parse` you pass after the signature verified.

```typescript
import { LicenseKey, LicenseError, type LicenseTerms } from '@telperion/node-utils/license';

interface License extends LicenseTerms {
  customer: string;
}

// Vendor side, once: keep the private key (PKCS#8 PEM) secret, ship the public key (raw 32 bytes, base64url) with the app
const { publicKey, privateKey } = LicenseKey.generateKeyPair();
const key = LicenseKey.sign<License>({ customer: 'Acme', issuedAt: 1_790_000_000, validUntil: 1_830_000_000 }, privateKey);

// App side
const options = {
  trustedKeys: [PUBLIC_KEY],
  parse: (payload: LicenseTerms & Record<string, unknown>): License => {
    if (typeof payload['customer'] !== 'string') throw new Error('customer must be a string');
    return payload as License;
  },
};

const license = LicenseKey.verify(process.env['LICENSE_KEY'], options); // throws LicenseError

// A running process notices expiry: emits the first LicenseError, then completes
LicenseKey.recheck(process.env['LICENSE_KEY'], options, 24 * 60 * 60 * 1000).subscribe((error) => shutDown(error.problem));
```

`verify` throws a `LicenseError` whose `problem` says why, and whose message never contains the key:

| `problem` | When |
| --- | --- |
| `malformed` | unset, or not two base64url segments with a 64-byte signature |
| `untrusted` | the signature verifies with none of `trustedKeys` (tampered, or signed with another key) |
| `invalid-payload` | signed, but not a JSON object with numeric `validUntil` and `issuedAt`, or `parse` threw (its message is kept) |
| `expired` | `validUntil` is not after `now` (default `Date.now()`; in `recheck`, the scheduler's time) |

### License Watch

`LicenseWatch` keeps a license status live in a long-running process. `watch(keys$, options)` verifies each new key of `keys$` (repeats and whitespace are ignored) and re-checks a working key every `recheckEvery` ms (one hour by default), so a new, removed or expired license is noticed without a restart. It emits a `LicenseStatus`: `{ state: 'valid', license }`, `{ state: 'grace', license, graceUntil }` (only with `grace`, see below), `{ state: 'missing' }` (no key) or `{ state: 'invalid', error, expiredLicense }` (a `LicenseError`, `expired` once a valid license ran out). Equal statuses in a row are emitted once. `status(key, options)` gives the status of a key now, without throwing.

Feed it a key that can change, e.g. one stored in Postgres and read again on `NOTIFY` with `PgNotifications.liveQuery`:

```typescript
import { LicenseWatch } from '@telperion/node-utils/license';
import { map } from 'rxjs';

const keys$ = notifications.liveQuery('licenses', () => licenses.findOneBy({ id: 1 })).pipe(map(row => row?.licenseKey));

LicenseWatch.watch(keys$, { trustedKeys: [VENDOR_PUBLIC_KEY], parse: payload => payload }).subscribe(status => {
  // status.state: 'valid' | 'grace' | 'missing' | 'invalid'
});
```

With `grace` (in ms), a license keeps working for some time after its end: its state is then `grace`, and `graceUntil` (seconds since the epoch, like `validUntil`) says until when. `license` is set in `valid` and `grace`, so `status.license` tells whether the app may work. `LicenseKey.verify` knows no grace period.

An expired status names the license that ended in `expiredLicense`, e.g. for an admin panel. `license` stays `null`, so it cannot pass for a valid one, and `expiredLicense` is `null` for every other problem (the payload cannot be trusted) and when `parse` cannot read it.

```typescript
import { days } from '@telperion/js-utils/time';

const status = LicenseWatch.status(key, { trustedKeys: [VENDOR_PUBLIC_KEY], parse, grace: days(14) });

if (status.state === 'grace') showWarning(`Works until ${new Date(status.graceUntil * 1000).toISOString()}`);
if (status.state === 'invalid' && status.expiredLicense) showExpired(status.expiredLicense.customer, status.expiredLicense.validUntil);
```

### License CLI

Vendors create the signing key and sign license keys with the `nu` binary, without writing code. Both commands need `rxjs` installed next to the package, as the `license` subpath does.

```bash
# Once: writes the private key (PKCS#8 PEM, mode 0600; an existing file is never overwritten)
# and prints the public key (raw 32 bytes, base64url) for the app's trustedKeys
npx nu license keypair --out vendor.pem

# Per customer: prints the license key
npx nu license sign --key vendor.pem --until 2027-12-31 --field customer="Acme Corp" --json-field seats=25 --json-field 'modules=["sso"]'
```

| Command | Options |
| --- | --- |
| `nu license keypair` | `--out <private.pem>` (required): where the private key is written |
| `nu license sign` | `--key <private.pem>` (required); `--until <ISO date>` (required): `validUntil`; `--issued <ISO date>`: `issuedAt` (default: now); `--field name=value`: a string field; `--json-field name=<JSON>`: a JSON field (both repeatable) |

The dates are ISO 8601 dates or date-times (`2027-12-31`, `2027-12-31T23:59:59Z`), signed in seconds since the epoch; `--until` must be after `--issued`. Fields may not be named `validUntil` or `issuedAt`. Only the public key and the license key are printed, never the private key; errors go to stderr with exit code 1.

The same from code, e.g. in a vendor's issuing script: `LicenseVendor.writeKeyPair(path)` and `LicenseVendor.issue({ privateKeyFile, validUntil, issuedAt, fields, jsonFields })`.

```typescript
import { LicenseVendor } from '@telperion/node-utils/license';

const key = await LicenseVendor.issue({ privateKeyFile: 'vendor.pem', validUntil: '2027-12-31', fields: ['customer=Acme'], jsonFields: ['seats=25'] });
```

To gate a NestJS service with these keys, see `LicenseGate` of [`@telperion/nest-pack/license`](https://github.com/telperiontech/telperion/tree/main/libs/nest-pack#licensing).

## Processes, Signals and Terminal

### Spawn Lines
Runs a command and emits every line of its stdout and stderr as `{ stream, text }`, as an Observable (`rxjs` 7). Completes when the process exits with code `0`; errors with a `ProcessExitError` (`exitCode`, `signal`, `command`, `args`) for another code or a signal, with Node's error when the command cannot start (`ENOENT`), and with an `AbortError` when `signal` aborts. The process starts on subscription, one per subscriber; unsubscribing or aborting ends it together with the processes it started (see [Process Tree](#process-tree)).

Line prefixes, readiness and sequential or parallel runs are RxJS composition:

```typescript
import { spawnLines } from '@telperion/node-utils/child-process';
import { concat, filter, firstValueFrom, from, map, merge, mergeMap, share } from 'rxjs';

// Prefix the lines of each app, all at once
merge(...apps.map(app => spawnLines('pnpm', ['nx', 'build', app]).pipe(map(line => `[${app}] ${line.text}`))))
  .subscribe(text => console.log(text));

// At most two at a time, or one after another
from(apps).pipe(mergeMap(app => spawnLines('pnpm', ['nx', 'build', app]), 2));
concat(spawnLines('pnpm', ['lint']), spawnLines('pnpm', ['test']));

// Wait until a server is ready while it keeps running and logging
const server = spawnLines('node', ['server.js'], { cwd, env, signal }).pipe(share());
server.subscribe(line => console.log(line.text));
await firstValueFrom(server.pipe(filter(line => /listening on/.test(line.text))));
```

| Option | Default | Description |
| --- | --- | --- |
| `stdin` | `'ignore'` | `'inherit'` hands the child this terminal's input |
| `signal` | | Kills the process and errors with an `AbortError` when aborted |
| `killSignal` | `'SIGTERM'` | Signal for unsubscribe, abort and `timeout` (outside Windows) |
| `cwd`, `env`, `shell`, `timeout`, … | | Node's `spawn` options (all but `stdio`) |

With `shell: true` the program runs as a child of the shell. On Windows unsubscribe and abort end the whole tree anyway; elsewhere spread `ProcessTree.spawnOptions` into the options, so the signal reaches the shell's process group:

```typescript
import { ProcessTree, spawnLines } from '@telperion/node-utils/child-process';

spawnLines('pnpm nx build api && pnpm nx serve api', [], { shell: true, ...ProcessTree.spawnOptions });
```

### Process Tree
`ProcessTree.kill(child, signal?)` ends a child process together with every process it started, which `child.kill()` does not reach (a shell's program, a dev server's workers). `spawnLines` uses it on unsubscribe and abort. On Windows `taskkill /T /F` terminates the whole tree (Windows has no signals). Elsewhere the signal (default `SIGTERM`) goes to the child's process group when the child leads one, and to the child alone otherwise; `ProcessTree.spawnOptions` (`detached: true` outside Windows, `windowsHide: true` on Windows) makes the child lead its group. A child in its own group no longer gets Ctrl+C from the terminal: end it on [`interrupted()`](#interrupted).

```typescript
import { spawn } from 'node:child_process';
import { ProcessTree } from '@telperion/node-utils/child-process';

const child = spawn('pnpm nx serve api', { shell: true, ...ProcessTree.spawnOptions });

ProcessTree.kill(child); // the shell, pnpm, nx and the server
```

### Run Process
The promise counterpart: resolves with `{ stdout, stderr }` (lines joined with `\n`) once the process exits with code `0`, rejects as `spawnLines` errors. A promisified `exec` without a shell or an output size limit.

```typescript
import { ProcessExitError, runProcess } from '@telperion/node-utils/child-process';

const { stdout } = await runProcess('git', ['rev-parse', 'HEAD']);

const changed = await runProcess('git', ['diff', '--quiet']).then(
  () => false,
  (error: unknown) => (error instanceof ProcessExitError && error.exitCode === 1 ? true : Promise.reject(error)),
);
```

### Dev Containers

`DevContainers` is the environment of this checkout, for end-to-end tests and scripts of a project that runs in [dev-containers](../../apps/dev-containers) 0.5 or later: its addresses, its containers, and commands in them. Container names and ports differ from checkout to checkout; with this none of them is written down in the project.

```typescript
import { DevContainers } from '@telperion/node-utils/dev-containers';

const dev = DevContainers.read('.workspace/dev.mjs'); // the project's bootstrap file

await page.goto(dev.url('web')); // https://pc.alice.dev.shop.example.com, or http://localhost:4000
const count = dev.exec('postgres', ['psql', '-U', 'admin', '-d', 'shop', '-tAc', 'SELECT count(*) FROM orders']);
```

- `DevContainers.read(bootstrap)`: asks the project's CLI once (`info`), which takes about a second. A checkout without an environment throws with what the CLI says
- `info`: what it said, typed: `slot`, `endpoints`, `apps`, `services`, `composeProjects`, …
- `url(name)`: the address of an app or service, or of a further subdomain of one
- `container(name)`: the name of its running container. It is kept, as a container has the same name after a restart; one that did not run yet is looked up again
- `exec(name, [program, ...args], { env?, input?, timeout? })`: runs a command there with `docker exec`, without the CLI, and returns its trimmed stdout. `env` does not show on the command line. No shell takes part

Failures are a `DevContainersError` with `exitCode`, `stdout` and `stderr`. The message has the program and its stderr, not the arguments.

Everything is synchronous, so that addresses can be constants of a test's module. For a command that streams its output, or must not block, give `container` to `runProcess` or `spawnLines`:

```typescript
await runProcess('docker', ['exec', dev.container('api'), 'node', 'dist/cli.js', 'migrate']);
```

### Terminal Symbols
Status markers for console output: `✓ ✗ ⚠ ℹ` where the terminal renders Unicode, `[OK] [FAIL] [WARN] [INFO]` otherwise, so the classic Windows console shows no `Γ£ô` mojibake. `supportsUnicode()` decides: always outside Windows; on Windows with a UTF-8 code page (`OutputEncoding`) or in Windows Terminal (`WT_SESSION`). `FORCE_ASCII=1` or `NO_UNICODE=1` turn Unicode off and `FORCE_UNICODE=1` on, before any other check.

```typescript
import { supportsUnicode, terminalSymbols } from '@telperion/node-utils/terminal';

const { ok, fail, warn, info } = terminalSymbols();

console.log(`${ok} built 12 files`);

terminalSymbols({ platform: 'win32', env: {} }); // ASCII_SYMBOLS: environment and platform default to this process
supportsUnicode(); // boolean
```

### Flush Stdio
`flushStdio()` resolves once everything written to stdout and stderr so far has been handed over. Await it before `process.exit()`: on Linux writes to a pipe are asynchronous, and `process.exit()` drops what is still queued, so output beyond the pipe's buffer (about 64 KB) is cut off without an error. It never rejects, also when the reader closed the pipe early (`my-cli | head`), and it waits for a slow reader.

```typescript
import { flushStdio } from '@telperion/node-utils/stdio';

console.log(report);
await flushStdio();
process.exit(0);
```

### Interrupted
`interrupted(signals?)` emits the signal once when this process is asked to stop (`SIGINT` for Ctrl+C and `SIGTERM` by default), then completes. End long-running work on it with `takeUntil`, so its `finalize` steps (closing watchers, ending child processes) run before the process exits. While it is subscribed the signals no longer end the process by themselves; the process exits once nothing else keeps it running.

```typescript
import { interrupted } from '@telperion/node-utils/signals';
import { lastValueFrom, takeUntil } from 'rxjs';

await lastValueFrom(server$.pipe(takeUntil(interrupted())), { defaultValue: undefined });

interrupted(['SIGINT', 'SIGTERM', 'SIGHUP']); // the signals that count
```

### Watch Files
`watchFiles(globs, handle, { cwd, debounce })` watches files (with `glob-watcher`) and runs `handle` with the absolute path of every file that is added or changed, as an Observable of what the runs emit. Changes of one file run one at a time: a change during the file's previous run waits for it, and a burst within `debounce` (default 100 ms; editors that save through a temporary file) is one run. Different files run independently. The watcher starts on subscription and closes on unsubscribe.

```typescript
import { interrupted } from '@telperion/node-utils/signals';
import { watchFiles } from '@telperion/node-utils/watch';
import { copyFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { takeUntil } from 'rxjs';

watchFiles(['assets/*.svg'], path => copyFile(path, join('dist', basename(path))), { cwd: projectRoot })
  .pipe(takeUntil(interrupted()))
  .subscribe();
```

## Sitemap

### Write Sitemap
Writes `sitemap.xml` and `robots.txt` for a prerendered Angular app (`outputMode: "static"`, or the prerendered routes of `"server"`) from the `prerendered-routes.json` that `ng build` writes next to the `browser` folder. Run it after the build:

```bash
nu sitemap dist/apps/site --origin https://example.com --exclude /404 --exclude "/admin/*" --disallow /admin/ --lastmod now
```

In Git Bash on Windows, set `MSYS_NO_PATHCONV=1`: it rewrites arguments like `/404` into Windows paths. npm scripts and other shells are not affected.

```typescript
import { writeSitemap } from '@telperion/node-utils/sitemap';

const { routes, files } = await writeSitemap({
  distDir: 'dist/apps/site', // holds prerendered-routes.json
  origin: 'https://example.com',
  exclude: ['/404', '/admin/*', /^/drafts//], // e.g. the pages with noindex
  disallow: ['/admin/'], // robots.txt; false writes no robots.txt
  lastmod: new Date(),
});
// writes dist/apps/site/browser/sitemap.xml and robots.txt (outDir to change)
```

| Option | Default | Description |
| --- | --- | --- |
| `distDir` | | The app's output folder, the one that holds `prerendered-routes.json` |
| `origin` | | Where the site is served (with the base path, if any) |
| `outDir` | `<distDir>/browser` | Where the files are written |
| `exclude` | `[]` | Routes left out of the sitemap: a path, a prefix ending in `/*`, or a `RegExp` |
| `lastmod` | | `<lastmod>` of every URL: a `Date` (written as `YYYY-MM-DD`) or a string |
| `disallow` | `[]` | Paths disallowed in `robots.txt` (everything allowed without any); `false` writes no `robots.txt` |

The parts are exported too: `prerenderedRoutes(distDir)` reads the route paths, `sitemapXml({ origin, routes, lastmod })` and `robotsTxt({ sitemap, disallow, allow })` build the files' text, `matchesRoute(path, patterns)` tests the `exclude` patterns.

## Markdown

### Write Markdown Module
Renders Markdown files (GitHub Flavored) at build time and writes them as a TypeScript module the app imports, e.g. legal texts kept as Markdown in the repo and shown by a prerendered site, so the page serves exactly what the repo reviews. Run it before the build. Requires `marked` (16 or later).

```typescript
import { writeMarkdownModule } from '@telperion/node-utils/markdown';

const { documents, file } = await writeMarkdownModule({
  files: { privacy: 'docs/privacy-policy.md', terms: 'docs/terms-of-service.md' },
  outFile: 'src/app/legal/legal-documents.generated.ts',
  exportName: 'LEGAL_DOCUMENTS',
  type: { name: 'LegalDocuments', from: './legal-document.model' },
});
```

writes

```typescript
// Generated by @telperion/node-utils/markdown: do not edit.
import type { LegalDocuments } from './legal-document.model';

export const LEGAL_DOCUMENTS: LegalDocuments = {
	"privacy": {
		"html": "<h1>Privacy Policy</h1>\n<p>…</p>",
		"draft": true
	},
	"terms": { … }
};
```

- HTML comments are notes for editors: they are dropped (also inside code blocks)
- A source that starts with `<!-- draft -->` is a draft (`draft: true`), e.g. to show a notice and set `noindex`
- Windows line endings are read as `\n`; the HTML is trimmed

| Option | Default | Description |
| --- | --- | --- |
| `files` | | A Markdown file per document name |
| `outFile` | | Where the module is written; missing folders are made |
| `exportName` | | The name of the exported constant |
| `type` | | `{ name, from }`: the constant's type, imported with `import type`; without it the constant is `as const` |
| `comment` | `Generated by @telperion/node-utils/markdown: do not edit.` | The comment on the first line |
| `indent` | `'\t'` | The object's indentation: a string, or a number of spaces |
| `draftMarker` | `<!-- draft -->` | What a draft starts with |
| `extensions` | `[]` | `marked` extensions, applied after GFM; they must render synchronously |

The parts are exported too, to use the data without a module: `renderMarkdown(source, { draftMarker, extensions })` returns `{ html, draft }`, `renderMarkdownFiles({ [name]: path }, options)` reads and renders files, `markdownModule(documents, { exportName, type, comment, indent })` builds the module's text.

## Metrics

### Prometheus Text
Writes metrics in the [Prometheus text exposition format](https://prometheus.io/docs/instrumenting/exposition_formats/) 0.0.4 without a client library: you keep the numbers (e.g. in a reducer's state) and render them when `/metrics` is scraped. The Node counterpart of go-kit's `promtext`.

```typescript
import { CONTENT_TYPE, family, histogram, processFamilies } from '@telperion/node-utils/promtext';

@Get('metrics')
@Header('Content-Type', CONTENT_TYPE)
@Header('Cache-Control', 'no-store')
metrics(): string {
  return [
    family({ name: 'relay_sockets', type: 'gauge', help: 'Sockets in rooms.', samples: [{ value: state.sockets }] }),
    family({
      name: 'relay_closes_total',
      type: 'counter',
      help: 'Sockets closed, by close code.',
      samples: Object.entries(state.closes).map(([code, value]) => ({ labels: { code }, value })),
    }),
    histogram({ name: 'relay_frame_bytes', help: 'Size of received frames.', series: [{ buckets: [[256, 120], [1024, 180]], sum: 61_440, count: 183 }] }),
    processFamilies(),
  ].join('');
}
```

```text
# HELP relay_sockets Sockets in rooms.
# TYPE relay_sockets gauge
relay_sockets 42
# HELP relay_closes_total Sockets closed, by close code.
# TYPE relay_closes_total counter
relay_closes_total{code="4001"} 3
...
```

| Export | Writes |
| --- | --- |
| `family({ name, type, help, samples })` | A `counter`, `gauge` or `untyped` family: HELP, TYPE and one line per `{ labels?, value }` |
| `summary({ name, help, series })` | A summary: per series `{ labels?, quantiles: [[0.5, v], …], sum, count }` the `quantile` samples, `_sum` and `_count` |
| `histogram({ name, help, series })` | A histogram: per series `{ labels?, buckets: [[le, cumulativeCount], …], sum, count }` the `_bucket` samples (the `+Inf` bucket is added), `_sum` and `_count` |
| `processFamilies(stats?)` | `process_cpu_seconds_total`, `process_resident_memory_bytes`, `process_start_time_seconds`, `nodejs_heap_used_bytes` (names of the official clients); `processStats()` reads them |
| `header(name, type, help)`, `sample(name, value, labels?)`, `labels(values)`, `quote(value)`, `escapeHelp(help)`, `formatValue(value)` | The parts, as go-kit's `Header`, `Sample`, `Labels` and `Quote` |
| `CONTENT_TYPE` | `text/plain; version=0.0.4; charset=utf-8` |

- HELP text escapes backslash and newline; label values escape backslash, double quote and newline. Values write `+Inf`, `-Inf` and `NaN` as Prometheus reads them
- Metric names must match `[a-zA-Z_:][a-zA-Z0-9_:]*` and label names `[a-zA-Z_][a-zA-Z0-9_]*` (not starting with `__`); `le` and `quantile` are set by the writer. Anything else throws a `PromtextNameError` when rendered, instead of failing the whole scrape in Prometheus
- Keep label values bounded (codes, results, routes): every distinct set is a series of its own

To guard `/metrics` with a bearer token, see `createBearerTokenGuard` of [`@telperion/nest-pack/auth`](https://github.com/telperiontech/telperion/tree/main/libs/nest-pack#readme).

### Event Loop Delay
The event-loop delay of the process per window, as an Observable (`rxjs` 7). Each subscription enables a `monitorEventLoopDelay` histogram, emits the percentiles, `max` and `mean` in seconds when a window ends and resets it, so every emission covers its own window; unsubscribing disables the histogram. The sampling resolution is subtracted, so an idle loop reads about 0.

```typescript
import { eventLoopDelay } from '@telperion/node-utils/event-loop';
import { family } from '@telperion/node-utils/promtext';
import { map, shareReplay } from 'rxjs';

const lag$ = eventLoopDelay({ window: 10_000 }).pipe(shareReplay(1)); // { p50, p99, max, mean }

lag$.pipe(map(({ p50, p99, max }) =>
  family({
    name: 'event_loop_lag_seconds',
    type: 'gauge',
    help: 'Event-loop delay over the last 10 s window.',
    samples: [
      { labels: { quantile: '0.5' }, value: p50 },
      { labels: { quantile: '0.99' }, value: p99 },
      { labels: { quantile: '1' }, value: max },
    ],
  }),
));

eventLoopDelay({ percentiles: [90, 99.9] }); // emits { p90, 'p99.9', max, mean }
```

| Option | Default | Description |
| --- | --- | --- |
| `window` | `10_000` | Length of a window in milliseconds; one emission per window |
| `resolution` | `10` | Sampling interval of the histogram in milliseconds, subtracted from every value |
| `percentiles` | `[50, 99]` | Percentiles to report, each as `p<percentile>` |

Every subscriber gets a histogram of its own: share the Observable to read it in several places.

## OpenID Connect

### OIDC Relying Party
A minimal OpenID Connect relying party for any standard provider: sign people in with an identity provider, or federate one provider to another.

- Authorization code flow with PKCE (`S256`), `state` and `nonce`; `client_secret_basic` at the token endpoint, or `client_secret_post` (`clientAuth`)
- ID tokens verified against the provider's JWKS: signature (RS256, ES256, PS256), `iss`, `aud`, `exp` (required) and `nonce`, and never an access token (`typ: at+jwt`); the callback's `iss` is checked too (RFC 9207)
- `refresh` re-reads the profile from a new ID token or the userinfo endpoint and tells a refused refresh token (`OidcRelyingParty.Rejected`, `invalid_grant`) apart from other failures (`OidcRelyingParty.Failure`)
- `revoke` (RFC 7009) and `endSessionUrl` (RP-Initiated Logout, when `providerLogout` is on)
- The discovery document (`<issuerUrl>/.well-known/openid-configuration`) is fetched on first use and cached; its `issuer` must equal `issuerUrl`. A failed fetch is retried on the next call.
- `endpoints` completes or replaces what the discovery document says, for a provider whose document leaves an endpoint out
- `claims` maps the profile: which claims hold the email, the name and the photo URL (`picture` by default; only `https` URLs count), and whether a missing `email_verified` counts as verified (`trustEmail`, e.g. for a company directory; an explicit `false` never does). `email_verified` may be a boolean or the string `"true"` / `"false"`.
- `clientSecret` may renew (a function or an Observable, e.g. `ClientSecretJwt.renewed` for providers that want a signed JWT, like Sign in with Apple), and `authorizationParams` adds parameters to the authorization URL (e.g. `response_mode=form_post`)

```typescript
import { OidcRelyingParty } from '@telperion/node-utils/oidc';

const rp = new OidcRelyingParty({
  issuerUrl: 'https://id.example.com',
  clientId: 'my-app',
  clientSecret: env.OIDC_CLIENT_SECRET,
  scope: 'openid email profile offline_access',
  claims: { email: 'email', name: 'name', trustEmail: false },
  redirectUri: 'https://app.example.com/auth/callback',
  logger: new Logger('Oidc'), // Nest's Logger, console, or nothing
});

// Sign-in: keep the request between the redirect and the callback (e.g. in an HmacSeal cookie)
const request = rp.newRequest();
redirect((await rp.authorizationUrl(request)).href);

// Callback: check `state` against the kept request first
const { identity, refreshToken } = await rp.complete(query.code, request, query.iss);
// identity: { issuer, subject, email, emailVerified, name }
```

#### Providers with an incomplete discovery document

Some providers publish a discovery document without a `token_endpoint`, or expect the client secret in the request body instead of an `Authorization` header. Both are configuration:

```typescript
const rp = new OidcRelyingParty({
  issuerUrl: 'https://id.example.com',
  clientId: 'my-app',
  clientSecret: env.OIDC_CLIENT_SECRET,
  scope: 'openid email',
  claims: { email: 'email', name: 'name', trustEmail: false },
  redirectUri: 'https://app.example.com/auth/callback',
  endpoints: { token: 'https://api.example.com/oauth/token' },
  clientAuth: 'client_secret_post',
});
```

| Option | Default | Description |
| --- | --- | --- |
| `endpoints` | `{}` | `authorization`, `token`, `jwks`, `userinfo`, `endSession`, `revocation`: each replaces the discovery document's endpoint of that kind; the ones left out stay as discovered. The issuer always comes from the document. |
| `clientAuth` | `'client_secret_basic'` | How the client id and secret are sent on code exchange, refresh and revocation: `client_secret_basic` in an `Authorization: Basic` header, `client_secret_post` as `client_id` and `client_secret` in the form body with no `Authorization` header |

Discovery still has to answer with the `issuer`, and without a required endpoint (authorization, token, JWKS) from either source every call fails with an `OidcRelyingParty.Failure` that names what is missing. Every check stays in place: `state` is the caller's, and `nonce`, `iss`, `aud`, the signature and PKCE are verified as for any provider. The requests to the token endpoint are form POSTs.

#### Renewing client secrets and extra authorization parameters

`clientSecret` takes a fixed string, a function (`() => string | Promise<string>`, called for every request) or an Observable (every request takes its first value, so it should replay the current secret, e.g. with `shareReplay(1)`). Every request that authenticates the client reads it again: code exchange, refresh and revocation. A secret that fails, or doesn't come within ten seconds, fails the request with an `OidcRelyingParty.Failure` (`Client secret unavailable: ...`); `revoke` logs it.

`authorizationParams` adds parameters to the authorization URL, e.g. `{ response_mode: 'form_post' }` or `{ prompt: 'select_account' }`. The parameters the relying party sets itself (`response_type`, `client_id`, `redirect_uri`, `scope`, `state`, `nonce`, `code_challenge`, `code_challenge_method`) cannot be set there: the constructor throws a `TypeError` naming them, so a misconfiguration shows at startup instead of weakening a check.

`email_verified` counts as a boolean or as the string `"true"` / `"false"` (Apple sends strings at times). Any other value counts as unverified, even with `trustEmail`, which covers only a missing claim.

#### Client secret JWTs (Sign in with Apple)

Some providers want the client to sign its secret itself: a short-lived JWT instead of a fixed value. `ClientSecretJwt.renewed(options)` is an Observable of the current secret that plugs into `clientSecret`: the first request signs one, the next ones reuse it while it has more than `renewBefore` left, and then a new one is signed. All requests share one signing, and a key that cannot sign fails that attempt only; the next request tries again. `ClientSecretJwt.sign(options, now?)` signs one secret.

| Option | Default | Description |
| --- | --- | --- |
| `issuer` | | The JWT's `iss` |
| `subject` | | The JWT's `sub`: the client id the secret goes with |
| `audience` | | The JWT's `aud`: the provider |
| `keyId` | | The header's `kid` |
| `privateKey` | | The PKCS #8 PEM (`-----BEGIN PRIVATE KEY-----`), with real or `\n`-escaped line breaks, or that PEM base64-encoded |
| `algorithm` | `'ES256'` | The JWS algorithm of the key |
| `lifetime` | one day | Milliseconds one secret is valid (`exp` - `iat`) |
| `renewBefore` | twelve hours | Milliseconds before its expiry a secret is replaced; more than 0 and less than `lifetime`, otherwise `renewed` throws a `RangeError` |
| `scheduler` | `asyncScheduler` | Gives the time and schedules the renewals |

Sign in with Apple: the team id is the `iss`, the Services ID is both the `sub` and the `clientId`, `https://appleid.apple.com` is the `aud`, the key is the `.p8` file of a Sign in with Apple key and its key id the `kid`. Apple accepts secrets valid for at most six months. Apple posts the callback (`response_mode=form_post` when the scope asks for the email or the name), sends `email_verified` as a string at times, and takes the client in the form body:

```typescript
import { ClientSecretJwt, OidcRelyingParty } from '@telperion/node-utils/oidc';

const rp = new OidcRelyingParty({
  issuerUrl: 'https://appleid.apple.com',
  clientId: env.APPLE_SERVICES_ID,
  clientSecret: ClientSecretJwt.renewed({
    issuer: env.APPLE_TEAM_ID,
    subject: env.APPLE_SERVICES_ID,
    audience: 'https://appleid.apple.com',
    keyId: env.APPLE_KEY_ID,
    privateKey: env.APPLE_PRIVATE_KEY,
  }),
  clientAuth: 'client_secret_post',
  authorizationParams: { response_mode: 'form_post' },
  scope: 'openid email name',
  claims: { email: 'email', name: 'name', trustEmail: false },
  redirectUri: 'https://app.example.com/auth/apple/callback',
});
```

#### ID tokens from a native app

A native app is a public client: it signs in at the provider itself (PKCE, no secret) and sends the ID token to its API, which verifies it once and starts its own session. `OidcIdTokenVerifier` makes the relying party's checks on such a token and answers the same identity as `complete`. It needs no client secret, redirect URI or scope.

```typescript
import { OidcIdTokenVerifier } from '@telperion/node-utils/oidc';

const verifier = new OidcIdTokenVerifier({
  issuerUrl: 'https://id.example.com',
  clientId: 'my-mobile-app', // the app's own client id: the token's `aud`
  claims: { email: 'email', name: 'name', trustEmail: false },
});

// 1. The app asks the API for a nonce, which the API stores with a short expiry, and signs in with it
// 2. The app sends the ID token
const identity = await verifier.verify(body.idToken, nonce => nonces.consume(nonce));
// identity: { issuer, subject, email, emailVerified, name, picture }
```

- The second argument gets the token's nonce, uses it up and answers whether it was valid: a boolean, a Promise or an Observable. Look the nonce up and delete it in one atomic step (e.g. `DELETE ... WHERE nonce = $1 AND expires_at > now() RETURNING nonce`), so that two requests with the same token can't both pass. When the expected nonce is already known, compare it: `nonce => nonce === expected`.
- It is called last, so a token that fails another check costs no nonce. An error it throws (e.g. the database is down) is passed on as it is.
- Everything else fails as `OidcIdTokenVerifier.Failure`, the same class as `OidcRelyingParty.Failure`: signature, `iss`, `aud`, a missing or past `exp`, a missing `sub` or nonce, or a provider that can't be reached.
- `typ: at+jwt` marks an access token and is refused; a missing `typ` is fine. A provider that marks its access tokens as plain `JWT` can't be told apart this way: there only `aud` and the nonce protect.
- ID tokens refreshed by the app have no nonce and are refused.
- `endpoints: { jwks }`, `fetch` and `logger` work as for `OidcRelyingParty`.

`fetch` replaces the global `fetch` for every request to the provider, the JWKS included, e.g. with a `publicOnlyConnector` dispatcher when the issuer comes from user input. Requires `jose` 6 and `rxjs` 7 (optional peer dependencies).

## Network

Guards for servers that fetch URLs their users enter (an identity provider's issuer, a webhook, an avatar URL) against server-side request forgery (SSRF): such a URL must not reach the server's own network, the cloud metadata service or anything else that is not on the public internet.

### Public Only Connector
`publicOnlyConnector(options)` is an undici connector that connects only to public addresses. Each connection resolves its host with `resolvePublic`, then connects to the resolved address, with the host name as the TLS server name, so certificates are still verified against the host. Since every connection is checked, redirects to internal addresses and DNS answers that change between the check and the connection (DNS rebinding) reach nothing either.

```typescript
import { publicOnlyConnector } from '@telperion/node-utils/net';
import { Agent } from 'undici';

const dispatcher = new Agent({ connect: publicOnlyConnector({ rejectUnauthorized: true }) });

await fetch(userUrl, { dispatcher }); // Node's fetch, or undici's fetch and request
```

- A refused host fails the request with a `NonPublicAddressError`: thrown by undici's `request`, the `cause` of undici's `fetch` `TypeError`, and the `cause` message of Node's own `fetch` (which wraps it in an `Error` of its own)
- `options` are those of undici's `buildConnector` (TLS options, `timeout`, keep-alive); `servername` is set per connection
- Requires `undici` 6 or 7 (optional peer dependency); the rest of `net` does not

### Resolve Public
`resolvePublic(host)` gives the address to connect to for a host, once every address it resolves to is public. It resolves with the system resolver (`dns.lookup`, all addresses in their order), so an IP literal resolves to itself and the brackets of a URL's IPv6 host are dropped first. A host that does not resolve, or has any address that is not public, rejects with a `NonPublicAddressError` carrying `host` and the resolved `addresses`. Connect to the address it gives, not to the host again: a second lookup may answer differently.

```typescript
import { resolvePublic } from '@telperion/node-utils/net';

const url = new URL(userUrl);
await resolvePublic(url.hostname); // check a URL when it is entered, e.g. to refuse it with a 400
```

### Is Public Address
`isPublicAddress(address)` tells whether an IP address is on the public internet. It is `false` for the IANA special-purpose ranges (loopback, private, shared CGNAT, link-local, documentation, benchmarking, multicast, reserved; IPv6 unique local, link-local, site-local, NAT64, 6to4, Teredo, …), for an IPv4-mapped IPv6 address of such an IPv4 address (`::ffff:127.0.0.1`), and for anything that is no IP address (a host name, or an IPv6 address in URL brackets).

```typescript
import { isPublicAddress } from '@telperion/node-utils/net';

isPublicAddress('93.184.215.14'); // true
isPublicAddress('169.254.169.254'); // false
isPublicAddress('::ffff:10.0.0.1'); // false
```

### Host Allowlist
`HostAllowlist` lists the hosts such URLs may be on; `EnvField.hosts()` reads one from a comma-separated variable. An entry is a host (`idp.example.com`) or an IP address for that host only, or `*.example.com` for the subdomains of `example.com` at any depth (not `example.com` itself). Matching ignores case, a trailing dot and the brackets of a URL's IPv6 host; international names are written as a URL's `hostname` gives them (`xn--…`). An empty list admits every host. Any other entry makes the variable invalid, and the message never contains it.

```typescript
import { defineEnv, EnvField } from '@telperion/node-utils/env';

const env = defineEnv({ fields: { ISSUER_HOSTS: EnvField.hosts() } })(process.env);
// ISSUER_HOSTS=idp.example.com, *.example.org

env.ISSUER_HOSTS.admits(new URL(issuer).hostname); // idp.example.com, tenant.example.org: true; example.org: false
```

`HostAllowlist.from(entries)` builds one from a list without the environment (a `TypeError` for an invalid entry), and `HostAllowlist.isEntry(entry)` checks one entry. An allowlist only says which names may be asked for: check the addresses as well, with `resolvePublic` or `publicOnlyConnector`, since an admitted name may still resolve to an internal address.

## Postgres

### Postgres Notifications
Postgres `LISTEN` as RxJS observables, over one dedicated connection. Requires `pg` (8) and `rxjs` (7) in your project.

```typescript
import { PgNotifications } from '@telperion/node-utils/pg';
import { exhaustMap, retry } from 'rxjs';

const notifications = new PgNotifications(PgNotifications.connector(process.env.DATABASE_URL!, { ssl: false }));

notifications.listen('orders').pipe(
  exhaustMap(() => readNewOrders()), // on `null`, and after each notification
  retry({ delay: 1000 }), // reconnects after connection errors
).subscribe(orders => send(orders));
```

- `new PgNotifications(connect)` takes a function that opens a new, connected `pg.Client`. Use a dedicated client, not one from a pool: `LISTEN` belongs to a session. `PgNotifications.connector(connectionString, options?)` creates one (`options` are other `pg.Client` options, e.g. `ssl`)
- `listen(channel)` returns an `Observable<string | null>`: `null` first, once `LISTEN` is in place, then each notification's payload (`''` without one)
- The connection is opened by the first subscriber and closed after the last one leaves. Each channel is `LISTEN`ed while it has subscribers and `UNLISTEN`ed after; subscribers of a channel share one `LISTEN`
- Late subscribers get the channel's last value again
- A connection error, or the connection ending (`PgNotifications.ConnectionEndedError`), errors every stream; the next subscriber opens a new connection. A failed `LISTEN` errors only its channel
- `LISTEN` and `UNLISTEN` run one after another on the connection, never side by side, which `pg` 9 refuses
- Channel names are quoted, so they are case-sensitive and may contain any character. Postgres truncates them to 63 bytes: use shorter names

**Reading without gaps**: read the current state when `null` arrives. Everything committed before it is in the database, and everything committed after it will be notified. Postgres delivers notifications only after commit and may fold identical ones together, so treat a notification as "something changed, read on", not as the change itself.

### Live Query
`notifications.liveQuery(channel, read, { retryDelay? })` keeps the result of `read` live: it reads once `LISTEN` is in place, then again after each notification of the channel. Use it for state every instance of an app keeps in memory, e.g. settings an admin changes.

```typescript
const settings$ = notifications.liveQuery('settings', () => settingsRepository.findOneBy({ id: 1 }));

// where settings are saved, in the same transaction:
const { text, values } = PgNotifications.notification('settings');
await manager.query(text, values); // or client.query(PgNotifications.notification('settings')) with pg
```

- `read(payload)` gets the notification's payload (`null` for the first read) and returns a promise or an observable; a newer notification cancels a read in flight
- When the connection or a read fails, it listens and reads again after `retryDelay` ms (default 1000); the stream does not error
- Subscribers share one read per notification and get the last result at once; it stops listening after the last one leaves
- `PgNotifications.notification(channel, payload = '')` is the `pg_notify` statement (`PgStatement`, see below). Run it in the transaction that makes the change: Postgres delivers it after commit, and not at all after a rollback

### Advisory Locks
Transaction-level advisory locks (`pg_advisory_xact_lock`) on string keys, for changes that check something and then write, e.g. "add a member unless the organization reached its limit": while one transaction holds the organization's lock, a second request at the same moment waits instead of passing the same check. Requires `rxjs` (7) for `transaction`.

```typescript
import { PgAdvisoryLocks } from '@telperion/node-utils/pg';

// TypeORM: a DataSource or an EntityManager
PgAdvisoryLocks.transaction(dataSource, [`organization:${organizationId}`], manager =>
  manager.query('INSERT INTO members (…) SELECT … WHERE (SELECT count(*) FROM members WHERE …) < $3 RETURNING *', [/* … */]),
).subscribe(rows => …);

// pg: first statement of a transaction you opened
await client.query(PgAdvisoryLocks.statement([`organization:${organizationId}`]));
```

- `PgAdvisoryLocks.transaction(database, keys, work, { isolationLevel? })` returns a cold `Observable`: each subscription opens a transaction, takes the locks, runs `work(session)` (a promise or an observable) and commits with its last value; it rolls back when `work` errors. `database` is a TypeORM `DataSource` or `EntityManager`, or anything with `transaction(isolationLevel, work)` whose session has `query(text, values)`. The isolation level is `'READ COMMITTED'` by default
- `PgAdvisoryLocks.statement(keys)` is the locking statement alone, for other drivers
- Keys are hashed to 64-bit lock ids (`hashtextextended(key, 0)`); prefix them (`organization:<id>`) so unrelated keys don't share a lock by accident
- A call's locks are taken in one query, distinct and sorted, so two calls that share keys never deadlock. They are released when the transaction ends

`PgStatement` is `{ text, values }`, the shape of `pg`'s `QueryConfig`: pass it to `client.query` as it is, or as `manager.query(text, values)` in TypeORM.

### Postgres Errors

`PgErrors` turns Postgres errors into the errors of your domain. It reads the SQLSTATE (`code`) and fields (`constraint`, `detail`, `table`) of a `pg` error, also when an ORM wrapped it (TypeORM's `QueryFailedError.driverError`, or `cause`), without depending on either. `uniqueViolation(toError)` and `rethrow({ [code]: toError })` make handlers for `catchError` or `Promise.catch` that rethrow matching errors as yours and every other error as it is.

```typescript
import { PgErrors } from '@telperion/node-utils/pg';
import { catchError, defer } from 'rxjs';

defer(() => organizations.insert({ slug })).pipe(
  catchError(PgErrors.uniqueViolation(() => new ConflictException('The slug is taken'))),
);

repository.save(member).catch(PgErrors.rethrow({
  [PgErrors.UNIQUE_VIOLATION]: ({ constraint }) => new ConflictException(`Taken: ${constraint}`),
  [PgErrors.FOREIGN_KEY_VIOLATION]: () => new NotFoundException('No such user'),
}));

PgErrors.code(error); // '23505', or undefined for errors not from Postgres
```

### Predicates
`PgPredicates` compiles predicates of `@telperion/js-utils/predicate` to a Postgres condition over `jsonb` values, so the database filters rows the way `Predicates.test` filters records. Both answer the same conformance table (`@telperion/js-utils/predicate/conformance`), which this package runs against a real Postgres: lists match when any item does, empty values are never `in`, comparisons never cross types, strings compare by code unit (`COLLATE "C"`), and a missing value never makes a rule `NULL`, so `not` stays the opposite. Field names and arguments are parameters.

```typescript
import { PgPredicates, PgSql } from '@telperion/node-utils/pg';

const where = new PgPredicates().compile(predicate, { column: PgPredicates.jsonb('item.values') });
const { text, values } = PgSql.sql`SELECT id FROM item WHERE project_id = ${projectId} AND ${where}`.statement();

await client.query(text, values); // TypeORM: manager.query(text, values)

// Operators and emptiness of your own, twins of the ones given to Predicates
const checked: PgPredicates.Operator = (value, arg) => PgSql.sql`(${value} IS NOT DISTINCT FROM 'true'::jsonb) = ${arg}::boolean`;
new PgPredicates({ ops: { ...PgPredicates.CORE, checked }, empty: value => PgSql.sql`${PgPredicates.empty(value)} OR ${value} = 'false'::jsonb` });
```

- `compile(predicate, { column })` returns a `PgSql` fragment; `column(field)` gives the field's `jsonb` value (SQL `NULL` when missing), and `PgPredicates.jsonb(column)` reads it as a key of a `jsonb` column
- `PgPredicates.CORE` are the twins of `Predicates.CORE`; `PgPredicates.REGEX` is opt-in (Postgres patterns differ from JavaScript ones in places)
- Check predicates of unknown origin with `Predicates.check` first: the compiler trusts its input

### SQL Fragments
`PgSql.sql` is a template tag for SQL with parameters: interpolated values become parameters, interpolated fragments are embedded with their own, so fragments compose without counting `$n`. `statement(first?)` numbers them into a `PgStatement`.

```typescript
import { PgSql } from '@telperion/node-utils/pg';

const { sql, raw, join } = PgSql;
const owner = sql`owner_id = ${ownerId}`;

sql`SELECT * FROM ${raw('task')} WHERE ${join([owner, sql`status = ANY(${['open', 'review']})`], ' AND ')}`.statement();
// { text: 'SELECT * FROM task WHERE owner_id = $1 AND status = ANY($2)', values: [ownerId, ['open', 'review']] }
```

`raw(text)` is SQL text as it is: never pass text from users.

### Outbox Watermark
`PgOutboxWatermark` tells how far an outbox table can be read in the order of its sequence column without missing a row. A sequence value (`bigserial`, an identity column) is given when a row is inserted, not when its transaction commits, so a reader that follows the column alone can pass a row that commits later: 11 commits, the reader moves past it, then 10 commits and is never read. Requires Postgres 13 or later, and `rxjs` (7).

```typescript
import { PgOutboxWatermark } from '@telperion/node-utils/pg';
import { distinctUntilChanged, interval } from 'rxjs';

const watermark = new PgOutboxWatermark(dataSource, { table: 'outbox' }); // a TypeORM DataSource, or a pg Pool

watermark.watch(interval(1000)).pipe(distinctUntilChanged()).subscribe(settled => readUpTo(settled));
```

When it sees rows past its last mark, it notes the highest committed value and takes a transaction id after it (a **mark**). Every transaction that holds a lower value is older than that id, so once no older transaction runs any more (`pg_snapshot_xmin(pg_current_snapshot())` has passed the mark), everything up to the mark's value is **settled**: committed, or never going to be.

- `new PgOutboxWatermark(database, { table, column = 'seq' })`: `database` is anything with `query(text, values)`; `table` is a name or its parts (`['app', 'outbox']`), quoted either way
- `watch(ticks)` returns an `Observable<number>`: the settled value after each tick, one look per tick. It never moves back, and starts at 0 with each subscription, so the first rows are settled on the second look at the earliest
- A transaction id is only taken when there is something new: an idle database uses none
- Any write transaction that stays open holds the watermark back, in whichever database of the server it runs; a transaction that only reads does not
- `look(marked)`, `PgOutboxWatermark.statement(options, marked)`, and the pure fold `PgOutboxWatermark.settle(state, look)` with `PgOutboxWatermark.START` and `PgOutboxWatermark.marked(state)` are the parts, for other schedules or drivers

It holds as long as:

- **a transaction has its id before it inserts into the outbox**: one that inserted, updated, deleted or locked (`FOR UPDATE`) a row before has; a transaction that writes nothing else runs `SELECT pg_current_xact_id()` first
- **the sequence has `CACHE 1`** (the default), so its values are handed out in order across connections
- the values fit a JavaScript number (below 2^53), and the looks run on their own, not inside a longer transaction

### Outbox Relay
`PgRelay` hands the rows of an outbox table to named consumers in the order of its sequence column, each consumer with a durable cursor, and never past the watermark. It knows neither what the rows are nor what a consumer does with them. Requires `rxjs` (7).

```typescript
import { PgOutboxWatermark, PgRelay } from '@telperion/node-utils/pg';
import { interval } from 'rxjs';

const relay = new PgRelay(dataSource, {
  source: PgRelay.rows('outbox'),
  watermark: new PgOutboxWatermark(dataSource, { table: 'outbox' }),
  consumers: [{ name: 'mailer', consume: (manager, rows) => manager.query('INSERT INTO mail_queue (outbox_seq) SELECT unnest($1::bigint[])', [rows.map(row => row['seq'])]) }],
  failed: error => logger.error(error),
});

relay.run(interval(1000)).subscribe(); // until unsubscribed
```

- A consumer's place is a row of the cursor table, locked while a batch is handed over (`FOR UPDATE SKIP LOCKED`): when several instances of a service run the relay, one at a time feeds a consumer and the others skip it
- `consume(session, rows)` runs inside the transaction that moves the cursor past the rows, so what it writes with `session` is written **exactly once** per row; when it rejects, nothing is written and the rows come again. Work that can fail or take long (a request to another system) is queued there and done elsewhere, at least once
- `run(ticks)` returns a cold `Observable<number>` of batch sizes: each tick looks at the watermark, then feeds every consumer that is behind it, batch after batch (`batch`, default 200) until one comes back short. Ticks during a round are skipped. A failure goes to `failed` and the relay starts again after `restart` ms (default 5000): the stream never errors
- `advance(consumer, safe)` hands over one batch up to `safe` and resolves with its size
- `source` reads the outbox: `PgRelay.rows(table, column = 'seq')` gives the rows as the driver does (every column, `bigint` as text with `pg`); for entities, give `{ read: (session, { after, upTo, limit }) => …, seq: event => … }`, e.g. a TypeORM repository's `find`
- `database` is a TypeORM `DataSource`, or anything with `query(text, values)` and `transaction(work)` whose session has `query`; `watermark` is anything with `watch(ticks)`
- It polls rather than listens: the watermark has to look again anyway until the transactions around a row have ended, and retries need a clock

The cursor table (`cursors`, default `relay_cursor`) is the service's to create, with one row per consumer; a consumer without a row is not fed:

```sql
CREATE TABLE relay_cursor (
  consumer   text        PRIMARY KEY,
  seq        bigint      NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- a consumer that starts with the rows to come (0 instead of the subquery: with every row there is)
INSERT INTO relay_cursor (consumer, seq) SELECT 'mailer', COALESCE(max(seq), 0) FROM outbox;
```

In a NestJS service, `PgRelayModule` of [`@telperion/nest-pack/relay`](https://github.com/telperiontech/telperion/tree/main/libs/nest-pack#relay) runs it from bootstrap to shutdown.

## Mail

### Mail Sender
Sends mail over SMTP with [nodemailer](https://nodemailer.com). An app that may run without a mail server calls it all the same: with mail off, every mail is `'skipped'`. Requires `nodemailer` (6 or later) in your project.

```typescript
import { MailSender, Smtp } from '@telperion/node-utils/mail';

const mail = new MailSender(Smtp.from(process.env));

await mail.verify(); // at startup: rejects when the server cannot be used
await mail.send({ to: 'ada@example.com', subject: 'Welcome', text: 'Hello Ada' }); // 'sent' or 'skipped'
```

- `send(mail)` tells three ends apart: `'sent'` once the server took the mail, `'skipped'` when mail is off, and nodemailer's error when the server refuses it or cannot be reached. Nothing is logged and nothing is retried
- `verify()` connects and signs in without sending a mail; with mail off it does nothing
- `enabled`: whether mails reach a server
- `new MailSender({ transport, from })` takes anything nodemailer's `createTransport` takes, `new MailSender(null)` turns mail off. In tests, `transport` is a [`MemoryMailTransport`](#memory-mail-transport)

`Smtp.from(env)` reads the server, and is `null` (mail is off) without `SMTP_URL` and `SMTP_HOST`:

| Variable | Meaning |
| --- | --- |
| `SMTP_URL` | `smtp://user:password@smtp.example.com:587`, or `smtps://…` for TLS from the start. Used instead of the parts below |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | The server in parts. The port is 465 with `SMTP_SECURE=true`, else 587, when unset |
| `SMTP_SECURE` | TLS from the start instead of STARTTLS; `true` for port 465 when unset |
| `SMTP_REQUIRE_TLS` | Refuse to send without TLS. When unset, `true` as soon as there is a user, whose password would travel readable; a local mail catcher without a user needs nothing |
| `MAIL_FROM` | The sender of every mail that does not name one, e.g. `Acme <no-reply@example.com>`. Required when mail is on |

It throws an `EnvValidationError` that names variables, never values. Spread `Smtp.envFields` into the `fields` of `defineEnv` to find mistakes at startup along with the others. A server that hangs is given up after 10 seconds without a connection and 30 seconds without an answer; nodemailer alone waits for minutes.

## Redis

### Redis Pub/Sub
Redis pub/sub as RxJS observables, the counterpart of `PgNotifications`. Requires `ioredis` (5) and `rxjs` (7) in your project.

```typescript
import { RedisPubSub } from '@telperion/node-utils/redis';
import { filter, map, retry } from 'rxjs';

const pubSub = new RedisPubSub(RedisPubSub.connector(process.env.REDIS_URL!));

pubSub.listen('huddle-events').pipe(
  filter(message => message !== null), // `null` first, once SUBSCRIBE is in place
  map(message => JSON.parse(message)),
  retry({ delay: 1000 }), // reconnects after the connection closed
).subscribe(event => handle(event));

await pubSub.publish('huddle-events', JSON.stringify(event));
await pubSub.close(); // on shutdown: closes the publisher connection
```

- `new RedisPubSub(connect)` takes a function that opens a new ioredis client; `RedisPubSub.connector(url, options?)` creates one
- `listen(channel)` returns an `Observable<string | null>`: `null` first, once `SUBSCRIBE` is in place, then each message. Subscribers of a channel share one `SUBSCRIBE`; late subscribers get the last value again
- The subscriber connection is opened by the first subscriber and closed after the last one leaves
- When the subscriber connection closes, every stream errors with `RedisPubSub.ConnectionClosedError` (its `cause` is the connection's last error). ioredis' own reconnect is not used for subscriptions, because messages published while it reconnects would be lost silently; retry instead, and read the state again on the new `null`. An `error` event alone does not end the streams. A failed `SUBSCRIBE` errors only its channel
- `publish(channel, message)` uses a second connection, opened on the first call and kept, with ioredis' reconnect, until `close()`

### Redis Lease Hash
Leases in one Redis hash: id → record with an expiry, e.g. who is connected to a room, kept alive while each client's stream is open and dropped by any server once its lease runs out. Requires `ioredis` (5); import it from `@telperion/node-utils/redis/redis-lease-hash` to leave `rxjs` out.

```typescript
import { Redis } from 'ioredis';
import { RedisLeaseHash } from '@telperion/node-utils/redis';

const redis = new Redis(process.env.REDIS_URL!);
const waiting = new RedisLeaseHash<{ displayName: string }>(redis, `room:${roomId}:waiting`, { lease: 12_000 });

await waiting.put(userId, { displayName });          // a fresh lease
await waiting.renew(userId);                         // while the stream is open; null once the entry is gone
await waiting.has(userId);                           // there, and its lease has not run out
const gone = await waiting.sweep();                  // [{ id, record, expiresAt }], each returned to one caller only
await waiting.remove(userId);                        // the removed entry, or null
```

- `new RedisLeaseHash<T>(client, key, { lease, ttl? })`: `lease` and `ttl` in ms. Every write renews the hash key's TTL, twice the lease by default, so an abandoned hash removes itself and expired entries are still there for a sweep
- Expiries are on the Redis clock (`TIME` inside Lua), so servers with skewed clocks agree on them
- Every operation is one Lua script, so servers never overwrite each other's changes; `sweep()` removes and returns each expired entry exactly once, however many servers sweep at the same time
- `put(id, record?)` adds or replaces an entry; `renew(id)` renews only an entry that is still there (a swept one is not brought back); `live()` lists the entries whose lease has not run out
- Entries are stored as `{"expiresAt":<ms>,...record}` with the expiry first, which the scripts change in place, so the record's bytes stay as written. Write the hash only through this class or in that format
- Instances are cheap (the scripts are hashed once, statically): make one per key

### Redis Script
A Lua script run with `EVALSHA`, and with `EVAL` when the server does not have it yet (`NOSCRIPT`, e.g. after a restart), which also loads it for the next call. `RedisScript.NOW` is a Lua prelude that sets `now` to the Redis clock in ms (with effect replication turned on where needed). Requires `ioredis` (5).

```typescript
import { RedisScript } from '@telperion/node-utils/redis';

class Jobs {
  static readonly #CLAIM = new RedisScript(`${RedisScript.NOW}
    if redis.call('SET', KEYS[1], ARGV[1], 'NX', 'PX', ARGV[2]) then return now end
    return false
  `);

  claim(id: string): Promise<number | null> {
    return Jobs.#CLAIM.run(this.redis, [`job:${id}`], [this.instanceId, 30_000]);
  }
}
```

- `run<T>(client, keys, args?)` takes any client with `evalsha` and `eval`, e.g. an ioredis `Redis`; Lua `false` and `nil` come back as `null`
- Keep scripts in `static` fields, so each is hashed once

## Testing

### HTTP Session
`fetch` with a cookie jar per host and no automatic redirects, for end-to-end tests of HTTP flows: follow redirects (e.g. the hops of an OAuth login) one by one and look at each response.

```typescript
import { HttpSession } from '@telperion/node-utils/testing/http';

const http = new HttpSession();
const login = await http.postJson(`${idp}/login`, { email, password }, { 'x-csrf-token': csrf });

expect(login.status).toBe(302);
await http.request(new URL(login.headers.get('location')!, idp));
expect(http.hasCookie(app, 'session')).toBe(true);
```

- `request(url, init?)`: `fetch` with the cookies stored for the URL's host (replacing a `cookie` header in `init`) and `redirect: 'manual'`; stores the cookies the response sets
- `postJson(url, body, headers?)`: POSTs `body` as JSON
- `cookie(url, name)` and `hasCookie(url, name)`: the cookies stored for the URL's host

For the JSON of an answer, or an error that holds what the server said, wrap the call in `jsonOf` of `@telperion/js-utils/fetch`: `await jsonOf<Item>(http.request(url), { status: 201 })`.

Cookies are kept per host, port included (browsers share them across ports). `Path`, `Domain`, `Secure`, `HttpOnly` and `SameSite` are ignored. A cookie is removed when a response sets it empty, with `Max-Age` 0 or less, or with an `Expires` in the past (`Max-Age` wins over `Expires`).

### Chrome Session
A headless Chrome with one page, for end-to-end tests: it records what goes wrong in the page, knows when the page has settled, keeps the files it saves, and leaves a screenshot of a test that failed. Requires `puppeteer-core` (26) and `rxjs` (7), and an installed Chrome.

```typescript
import { ChromeSession } from '@telperion/node-utils/testing/browser';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

describe('the board', () => {
  const chrome = ChromeSession.use({
    hooks: { beforeAll, afterAll, beforeEach },
    output: 'e2e/output', // screenshots of failed tests; add it to .gitignore
    ignore: ({ status }) => status === 401, // expected in this product
  });

  it('opens', async () => {
    await chrome().goto(`${origin}/board`); // waits until the page has settled

    expect(chrome().problems).toEqual([]);
  });
});
```

- `ChromeSession.use(options)`: a Chrome for the tests of the calling `describe`. `hooks` are Vitest's own functions, so the library imports no test framework. `args` adds command-line switches (e.g. `--accept-lang=en`), `chromePath` names the Chrome to start (by default `CHROME_PATH`, else the installed one)
- `problems`: uncaught errors, console errors, failed requests and answers of 400 or more, a line each. `ignore` gets each one as `{ kind, message, url?, status? }` and leaves out what the product expects. Requests the page cut off itself and a missing `favicon.ico` never count
- `goto(url)`, `reload()` and `settled(limit?)` wait until no request has waited for its answer for half a second. An open stream (server-sent events) has its answer and does not count, unlike in Puppeteer's `networkidle0`, which never comes on such a page. When the time is up, the error lists the requests still waiting
- `downloaded(ending, limit?)`: the path of a file the page saved, once it is whole
- `page` and `browser`: Puppeteer's own, to drive the page with
- `ChromeSession.launch(options?)`, `report(test, folder)` and `close()`: the same by hand, for other test frameworks

`PageProblems` records the problems of pages and workers you open yourself: `new PageProblems({ ignore }).watch(page)`, then read `list`.

### Event Stream
Reads a `text/event-stream` response as its events arrive, for end-to-end tests of live APIs. Unlike `EventSource`, it sends any headers (e.g. `Authorization`) and does not reconnect (for a client that does, see [`@telperion/sse`](https://github.com/telperiontech/telperion/tree/main/libs/sse)). Requires `rxjs` (7) and `@telperion/sse` (1), whose parser it uses.

```typescript
import { EventStream } from '@telperion/node-utils/testing/http';

const stream = await EventStream.open(`${api}/events`, {
  headers: { authorization: `Bearer ${token}` },
  ignore: event => event.type === 'ping', // keep-alive events
});

expect(stream.response.status).toBe(200);
await createItem();

const [created] = await stream.next(1); // { id, type, data }
expect(JSON.parse(created.data)).toMatchObject({ type: 'item.created' });

await stream.close();
```

- `EventStream.open(url, options?)`: sends the request (`options` are `fetch` options, `accept: text/event-stream` is added) and starts reading; check `response.status` before waiting
- `next(count, timeout = 15000)`: the first `count` events of the stream, counted from its start, as soon as they have arrived. Rejects when the time is up (`Got 1 of 2 events in 15000 ms`) or the stream ends first
- `events$`: every event from the start, then each new one, as an observable
- `close()`: aborts the request; resolves once reading has stopped

Waiting needs no test framework and does not poll. Events are parsed as the SSE standard says (by `EventStreamParser` of `@telperion/sse`): `event` (default `'message'`), multi-line `data`, and `id`, the last event ID, which carries over to later events (`''` before the first one) as in `EventSource`; comments (`: keep-alive`) and blocks without `data` are skipped, and any line ending is accepted.

### Webhook Receiver
A webhook endpoint on this machine (`http://127.0.0.1:<port>/hook`) for the system under test to deliver to: it keeps every request and answers 204, or the statuses you queue first. Requires `rxjs` (7).

```typescript
import { WebhookReceiver } from '@telperion/node-utils/testing/webhooks';

const receiver = await WebhookReceiver.listen<{ type: string }>();
const { secret } = await createWebhook({ url: receiver.url });

receiver.answer(500); // the first delivery fails, the retry gets 204
await createOrder();

const [failed, retried] = await receiver.received(2, { where: request => request.data.type === 'order.created' });

expect(retried.verify(secret).id).toBe(failed.headers['webhook-id']);
await receiver.close();
```

- `WebhookReceiver.listen<T>({ path = '/hook', status = 204 })`: starts on a free port of `127.0.0.1`; `T` is what the bodies hold. Requests of any method and path are kept and answered
- `answer(...statuses)`: queues statuses for the next requests, first in first out; afterwards requests get the default again
- `received(count, { where?, timeout = 30000 })`: the requests so far (those `where` keeps), as soon as there are at least `count`; `received(0)` answers at once with what has arrived. Rejects when the time is up (`Got 1 of 2 webhooks in 30000 ms`) or the receiver closes first
- `requests$`: every request so far, again after each new one, as an observable
- A request (`ReceivedWebhook<T>`) has `method`, `path`, `headers`, the raw `body`, `data` (the body parsed as JSON) and `verify(secrets, { tolerance?, now? })`, which checks its Standard Webhooks signature with `verifyWebhook` and throws a `WebhookVerificationError` when it does not hold
- `close()`: closes the connections and the port

Waiting needs no test framework and does not poll. The sender must be allowed to reach loopback addresses: one that refuses private addresses (see [Network](#network)) needs that turned off for the test.

### OIDC Provider
An OpenID Connect provider on this machine (`http://localhost:<port>`) for the system under test to sign people in with: discovery, JWKS, the authorization code flow, refresh, revocation and sign-out. Requires `jose` (6).

```typescript
import { TestOidcProvider } from '@telperion/node-utils/testing/oidc';

const provider = await TestOidcProvider.listen({ clientId: 'my-app', clientSecret: 'only-for-tests', redirectUri: `${api}/auth/callback` });
const ada = provider.account({ name: 'Ada' });

const login = await http.request(`${api}/auth/login`);
await http.request(provider.approve(login.headers.get('location')!, ada)); // Ada is signed in, without a browser

provider.account({ ...ada, name: 'Ada Lovelace' }); // the next refresh tells the new name
provider.forget(ada); // the next refresh is refused with invalid_grant
provider.available = false; // an outage: 503 to every request
await provider.close();
```

- `TestOidcProvider.listen({ clientId, clientSecret, redirectUri, postLogoutRedirectUris?, accounts?, port?, host = '127.0.0.1' })`: starts on a free port, or on `port`. `issuer` is `http://localhost:<port>`, also with another `host` (`0.0.0.0` in a container)
- `account(values?)`: adds an account (`subject`, `name`, `email`, `emailVerified`, `picture`) and makes up what you leave out; one with the same `subject` replaces it. `null` leaves a claim out
- `approve(authorizationUrl, account)` and `decline(authorizationUrl)`: where the browser goes next, the client's callback with a `code` or with `error=access_denied`. Both throw when the URL names another client or redirect URI
- `forget(account)`: its refresh tokens are refused, as when the account is deleted or signed out everywhere
- `available`: `false` answers every request with 503. `refusesSignOut`: `true` ends a sign-out on a page of the provider
- `refreshes`, `revoked` and `signOuts`: how many refresh tokens were exchanged, the tokens the client revoked, and where sign-outs went back to

It checks what a strict provider checks: the client id and secret (`client_secret_basic` or `client_secret_post`), the redirect URI, and the PKCE verifier (`S256`) when the request had a challenge. Codes and refresh tokens work once, and every refresh gives the next token. A browser that opens the authorization URL gets a page to pick an account from, so it also serves local development. Anyone signs in as anyone: never use it in production.

### Postgres Database
An empty Postgres database for the tests of one spec, reached by its URL like any other, so the code under test connects with its own driver, pool and migrations.

```typescript
import { TestDatabase } from '@telperion/node-utils/testing/pg';

const database = await TestDatabase.start({ external: process.env.TEST_DATABASE_URL });

const app = await startApi({ DATABASE_URL: database.url, DATABASE_POOL_SIZE: String(database.poolSize) });
// … requests …
await app.close();
await database.stop();
```

- By default it is [PGlite](https://pglite.dev), Postgres in WebAssembly, on a free port of `127.0.0.1`: no Docker, no server. Requires `@electric-sql/pglite` and `@electric-sql/pglite-socket`. It runs one session, so its clients must use a pool of one connection
- With `external`, the URL of a real Postgres server (13 or later), it is a new database there named `test_<random>`, which `stop()` drops along with the connections still open to it. Requires `pg`, and `CREATEDB` for the URL's user. The database in the URL is only connected to, never changed. An empty or missing `external` starts PGlite, so one environment variable set in CI chooses
- `url`: the connection URL. `poolSize`: how many connections the code under test may open, 1 for PGlite and 10 for an external server
- `concurrent`: whether requests run at the same time, only on an external server: skip the tests of races without it
- `stop()`: ends the database and what is in it. Close the app's connections first

PGlite loads its files with a dynamic `import()`, which Jest only allows under `node --experimental-vm-modules`; Vitest needs nothing.

### Free Port
A TCP port of this machine that nobody listens on right now, on IPv4 and IPv6: for a server that must be told its port before it starts, or whose address others need first.

```typescript
import { freePort } from '@telperion/node-utils/testing/pg';

const port = await freePort();
const api = spawn('node', ['dist/main.js'], { env: { ...process.env, PORT: String(port) } });
```

The port is free when it is found, not reserved. A server that can listen on port `0` needs no free port.

### Postgres Overlaps
Finds queries sent on a Postgres connection that is still running another one, e.g. a `Promise.all` inside a transaction. `pg` 8 puts them into a queue, so nothing runs faster and the mistake goes unseen; `pg` 9 refuses them. `pg` itself warns once per process, without the place.

```typescript
import { Client } from 'pg';
import { PgOverlaps } from '@telperion/node-utils/testing/pg';

const overlaps = PgOverlaps.watch(Client);

afterEach(() => overlaps.expectNone());
afterAll(() => overlaps.stop());
```

`expectNone()` throws with each statement and the first place in your own code that sent it, and starts over. The guard watches every connection of the class, also those of a pool or an ORM such as TypeORM, and changes nothing about what a query does. It counts queries that answer with a promise, not those with a callback, streams or cursors.

### Static Site
A built static site (e.g. the `browser` folder of a prerendered Angular app) served on a free port of `127.0.0.1`, for end-to-end tests of the build itself. It answers the way nginx does with `try_files $uri $uri/index.html =404` and `error_page 404 /404/index.html`: a path is its file, else its prerendered `index.html`, else the 404 page with status 404.

```typescript
import { StaticSite } from '@telperion/node-utils/testing/static-site';

const site = await StaticSite.serve('dist/apps/site/browser');

await page.goto(site.url('/pricing')); // dist/apps/site/browser/pricing/index.html
expect((await fetch(site.url('/missing'))).status).toBe(404); // 404/index.html
await site.close();
```

`headers` sends the response headers the real server would, e.g. a Content-Security-Policy that differs by path:

```typescript
const site = await StaticSite.serve('dist/apps/site/browser', {
  headers: path => ({ 'content-security-policy': path === '/checkout' ? checkoutPolicy : defaultPolicy }),
});
```

`fallback` is for a single-page app, whose routes have no file (nginx's `try_files $uri $uri/index.html /index.html`). A fixed page is the answer to every path without a file, a missing script too, which can hide a broken build; a function says which paths get one:

```typescript
import { extname } from 'node:path';

// Every route of the app; a missing script or image is still a 404
await StaticSite.serve('dist/apps/admin/browser', { fallback: path => (extname(path) ? null : 'index.html') });

// A prerendered site with an app under /console
await StaticSite.serve('dist/apps/site/browser', { fallback: path => (/^\/console(\/|$)/.test(path) ? 'index.csr.html' : null) });
```

- `StaticSite.serve(root, { fallback = null, notFound = '404/index.html', types?, headers? })`: starts on a free port of `127.0.0.1`. `notFound` is relative to the root; without that file, a plain `Not Found`. `types` adds or overrides content types by extension (`{ '.md': 'text/markdown' }`)
- `fallback`: the page, relative to the root, answered with status 200 where a path has no file and no `index.html`; or a function of the requested path that returns the page, or `null` for the 404 page. When the function throws, the answer is a 500 with the message
- `headers`: response headers by name, or a function that returns them for a path. The function gets the requested path: decoded, without the query, `..` and repeated slashes resolved, a trailing slash kept (`/pricing`, not the `/pricing/index.html` it finds; nginx's `$uri` is the found file by then). The 404 page gets the headers of the path that was asked for, a 400 gets none. They may override `content-type`, not `content-length`. When the function throws, the answer is a 500 with the message
- `origin` (`http://127.0.0.1:<port>`), `root` (the served folder, absolute) and `url(path = '/')`, the absolute URL of a path
- `close()`: closes the connections and the port

Content types are set for HTML, JavaScript, CSS, JSON, source maps, web manifests, XML, text, images (SVG, PNG, JPEG, GIF, WebP, AVIF, ICO), fonts (WOFF, WOFF2) and WebAssembly; other files are `application/octet-stream`. The query string is ignored, files are read on every request (a rebuild needs no restart), every method is answered alike, paths outside the root (`/..%2F..%2Fsecret`) are not served, and a path that is not valid percent-encoding gets 400.

### Memory Mail Transport
A nodemailer transport that keeps every mail in memory instead of sending it: no network, no SMTP server.

```typescript
import { MemoryMailTransport } from '@telperion/node-utils/testing/mail';
import { createTransport } from 'nodemailer';

const mails = new MemoryMailTransport();
const module = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(MAIL_TRANSPORT).useValue(createTransport(mails))
  .compile();

// … invite someone …
expect(mails.sent.at(-1)).toMatchObject({ to: 'carol@example.com', subject: 'Invitation' });
```

- `sent` holds every mail in order, as the options given to `sendMail` (the transporter's defaults merged in)
- `sendMail` resolves with the mail's `envelope` and `messageId`, like an SMTP transport
- With [`MailSender`](#mail-sender): `new MailSender({ transport: mails, from: 'app@example.com' })`
- It does not import `nodemailer`. `sent` is typed with the common fields (`from`, `to`, `cc`, `bcc`, `subject`, `text`, `html`); use `new MemoryMailTransport<SendMailOptions>()` for all of them

### TypeORM Memory Repository
Just enough of a TypeORM `Repository` for unit tests, keeping rows in an array. Requires `typeorm` (0.3 or 1.x) in your project.

```typescript
import { IsNull, MoreThan } from 'typeorm';
import { MemoryRepository } from '@telperion/node-utils/testing/typeorm';

const users = new MemoryRepository<User>({
  name: 'User', // used in EntityNotFoundError messages
  createDateColumn: 'createdAt', // filled on insert, like @CreateDateColumn()
  updateDateColumn: 'updatedAt', // set on save and update, like @UpdateDateColumn()
});
const service = new UserService(users.asRepository());

await users.save([
  users.create({ email: 'a@example.com', age: 30, deletedAt: null }),
  users.create({ email: 'b@example.com', age: 20, deletedAt: new Date() }),
]);

await users.findBy({ deletedAt: IsNull(), age: MoreThan(25) });
expect(users.rows).toHaveLength(2);
```

Options: `primaryKey` (default `'id'`), `generateId` (default `randomUUID`), `name`, `createDateColumn`, `updateDateColumn` (no date columns are set unless configured).

Methods: `create`, `save`, `insert`, `upsert` (one entity or an array), `find`, `findBy`, `findOne`, `findOneBy`, `findOneOrFail`, `findOneByOrFail` (throw TypeORM's `EntityNotFoundError`), `findAndCount`, `count`, `countBy`, `exists`, `existsBy`, `update`, `delete` (criteria may be `where` conditions or primary key values), `remove`, `clear`.

Queries:
- `where` as an object, or an array of objects (OR)
- operators: `IsNull`, `Not`, `Equal`, `In`, `Any`, `LessThan`, `LessThanOrEqual`, `MoreThan`, `MoreThanOrEqual`, `Between`, `Like`, `ILike`, `And`, `Or`
- `Like` is case-sensitive (as in PostgreSQL), `ILike` is not; comparisons with `NULL` columns are false, as in SQL
- `order` with several keys, `ASC`/`DESC`/`1`/`-1` and `{ direction, nulls }` (nulls last ascending, first descending by default)
- `skip` and `take`

Anything else throws `MemoryRepository.UnsupportedQueryError` with a clear message: `Raw()`, array and JSON operators, relations in `where` or `order`, and `null`/`undefined` as a condition value (use `IsNull()`, as TypeORM 1.x requires by default). `update` and `delete` reject empty criteria, like TypeORM.

Writing:
- `insert` refuses a primary key that exists already with TypeORM's `QueryFailedError` and the SQLSTATE `23505`, and then adds nothing
- `upsert(entities, conflictPaths)` updates the row whose `conflictPaths` equal the entity's, else adds the entity. An update sets the properties the entity has a value for and the update date. Two entities for one row are refused, as Postgres does (`21000`)
- The primary key is the only constraint the repository knows. Test code that relies on a unique index (`orIgnore()`, a unique violation that becomes a 409) with a [Postgres database](#postgres-database)

Rows are the entity objects themselves: `save` and `insert` store and fill in the object they receive (as TypeORM does), and finds return the stored objects.

### TypeORM Memory Data Source
Just enough of a TypeORM `DataSource` for unit tests of code that uses transactions: a `MemoryRepository` per registered entity, with `getRepository`, `manager` and `transaction`.

```typescript
import { MemoryDataSource } from '@telperion/node-utils/testing/typeorm';

const db = new MemoryDataSource();
const projects = db.register(Project, { createDateColumn: 'createdAt' }); // MemoryRepository options
const members = db.register(Member);
const service = new ProjectService(db.asDataSource());

await expect(service.createWithMembers({ name: 'Apollo', members: ['invalid'] })).rejects.toThrow();

expect(projects.rows).toEqual([]); // the failed transaction was rolled back
```

- `register(entity, options?)` adds a `MemoryRepository` for the entity and returns it, for seeding and assertions
- `repository(entity)` returns that `MemoryRepository`; `getRepository(entity)` returns it as TypeORM's `Repository`. Both throw TypeORM's `EntityMetadataNotFoundError` for entities that are not registered
- `manager` is an `EntityManager` with `getRepository`, `transaction`, `insert` and `upsert`; transaction work receives it
- `transaction(work)` and `transaction(isolationLevel, work)`: when `work` throws or rejects, every registered repository gets back its rows from before the transaction, and the error is rethrown. Nested transactions roll back on their own
- `asDataSource()` casts to the `DataSource` type the code under test injects

Not supported:
- isolation: the isolation level is accepted and ignored, and other calls see a transaction's changes at once
- locks: `lock` in find options is ignored
- column defaults: only what `MemoryRepository` options configure (primary key, create and update dates) is filled in
- `relations`: repositories are independent, nothing is joined or cascaded

`find` returns the stored objects and `update` changes them in place, so read the values you need (e.g. the old value for an audit entry) before calling `update`. After a rollback the repositories hold copies of the earlier rows: find rows again instead of reusing references.

## License

[MIT](./LICENSE)
