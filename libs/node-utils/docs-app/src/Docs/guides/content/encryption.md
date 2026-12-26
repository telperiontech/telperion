Signing with HMAC-SHA256 runs everywhere, so it lives in `@telperion/js-utils/crypto` (`hmacSha256`).

## AES-GCM Cipher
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

## Derive Key
Derives an independent key per purpose from one random secret, with HKDF-SHA256 (`purpose` is the HKDF `info`). The same secret and purpose always give the same key. Not for passwords: use `ScryptPasswordHasher` for those.

```typescript
import { AesGcmCipher, deriveKey, HmacSeal } from '@telperion/node-utils/crypto';

const seal = new HmacSeal(deriveKey(process.env.APP_SECRET!, 'myapp pending-authorization'));
const cipher = new AesGcmCipher(deriveKey(process.env.APP_SECRET!, 'myapp refresh-token'));
```

`deriveKey(secret, purpose, { length = 32, salt? }): Buffer`

## HMAC Seal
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
## SHA-256
Hashes text (as UTF-8) or bytes with SHA-256. Returns the 32-byte `Buffer`, or a string when you pass an encoding: `'hex'`, `'base64'` or `'base64url'` (no padding).

Typical use: store only the hash of an opaque token (refresh token, session id, authorization code) and look tokens up by hashing what the client sends. This is for high-entropy tokens, not passwords: hash passwords with a slow function such as scrypt (`ScryptPasswordHasher`) or argon2.

```typescript
import { sha256 } from '@telperion/node-utils/crypto';

sha256('abc'); // <Buffer ba 78 16 bf ...> (32 bytes)
sha256('abc', 'hex'); // 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'

await tokens.save({ hash: sha256(refreshToken, 'hex'), userId });
await tokens.findOneBy({ hash: sha256(presentedToken, 'hex') });
```

## Random Token
Creates an unguessable token from cryptographically secure random bytes, as base64url without padding. Use it for refresh tokens, session cookies, authorization codes, OAuth/OIDC `state` and `nonce`, and PKCE code verifiers.

The default of 32 bytes gives 256 bits of entropy (43 characters). The byte count must be a positive integer, otherwise it throws a `RangeError`.

```typescript
import { randomToken } from '@telperion/node-utils/crypto';

randomToken(); // 32 bytes, 43 characters
randomToken(48); // 48 bytes, 64 characters
```

## Issue Token
Issues an API token (a personal access token, an API key, an npm token) the way it should be kept: the token goes to its owner once, and only its hash and its recognizable start are stored. It is a random token with 256 bits of entropy behind a prefix that says whose it is, also to secret scanners.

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

## PKCE Challenge
Derives the PKCE `S256` code challenge from a code verifier (RFC 7636): the base64url SHA-256 of the verifier. The verifier must be 43 to 128 characters from `A-Z a-z 0-9 - . _ ~`, which `randomToken(32)` to `randomToken(96)` produce; `pkceChallenge` does not validate it.

```typescript
import { pkceChallenge, randomToken, safeEqual } from '@telperion/node-utils/crypto';

// Client
const verifier = randomToken();
const challenge = pkceChallenge(verifier); // send with code_challenge_method=S256

// Authorization server, on the token request
const valid = safeEqual(pkceChallenge(body.code_verifier), code.challenge);
```

## Safe Equal
Compares two secrets (strings as UTF-8, or bytes) in constant time without revealing their lengths. Both values are hashed with SHA-256 first and the digests are compared with `timingSafeEqual`, so a length mismatch doesn't return early. Use it for client secrets, PKCE checks, API keys and signatures.

```typescript
import { safeEqual } from '@telperion/node-utils/crypto';

if (!safeEqual(presentedSecret, client.clientSecret)) {
  throw new UnauthorizedException();
}
```
