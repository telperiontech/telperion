## Scrypt Password Hasher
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

## PHC Password Hasher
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

### Legacy formats
A legacy format reads hashes an application wrote in its own notation of a standard algorithm and translates them to the standard one, which is then verified and exported. Two come with the package:

| Format | Stored as | Normalization |
| --- | --- | --- |
| `new ScryptParamsPasswordFormat()` | `scrypt$<N>$<r>$<p>$<salt>$<hash>`, base64url | `NFKC` (pass another to the constructor) |
| `ScryptPasswordHasher.format` | `scrypt$<salt>$<hash>`, base64, N = 16384, r = 8, p = 1 ([Scrypt Password Hasher](/node-utils/guides/passwords#scrypt-password-hasher)) | `none` |

Others implement `LegacyPasswordFormat`: `name`, `normalization`, `matches(stored)` and `toStandard(stored)`, which returns a PHC string (or a bcrypt hash).

## PHC String
`PhcString.parse(text)` splits a PHC string into `{ id, version, params, salt, hash }` (`undefined` for anything else, or a string without salt and hash); `PhcString.format(phc)` writes one, salt and hash in base64 without padding.

```typescript
import { PhcString } from '@telperion/node-utils/crypto';

PhcString.parse('$scrypt$ln=15,r=8,p=1$c2FsdA$aGFzaA');
// { id: 'scrypt', params: { ln: '15', r: '8', p: '1' }, salt: <Buffer>, hash: <Buffer> }
```
