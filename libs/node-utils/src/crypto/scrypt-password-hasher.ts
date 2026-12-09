import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

import type { LegacyPasswordFormat } from './legacy-password-format';
import { PhcString } from './phc-string';

/**
 * Hashes passwords with scrypt and verifies them against stored hashes
 *
 * Stored format: `scrypt$<salt>$<hash>`, both parts base64 (16-byte random salt, 64-byte key, Node's default
 * scrypt cost: N = 16384, r = 8, p = 1). The format is stable: hashes written by any version verify with later versions.
 *
 * ```typescript
 * import { ScryptPasswordHasher } from '@telperion/node-utils/crypto';
 *
 * const hasher = new ScryptPasswordHasher();
 *
 * const stored = await hasher.hash(password);
 * const valid = await hasher.verify(presented, stored);
 * ```
 *
 * To move to Argon2, read its hashes with {@link ScryptPasswordHasher.format} in a {@link PhcPasswordHasher}.
 */
export class ScryptPasswordHasher {
  static readonly #PREFIX = 'scrypt';
  static readonly #SALT_LENGTH = 16;
  static readonly #KEY_LENGTH = 64;
  static readonly #BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
  static readonly #scrypt = promisify(scrypt) as (password: string, salt: Buffer, keyLength: number) => Promise<Buffer>;
  /** Node's default scrypt cost, as `ln` (log2 N), `r` and `p` */
  static readonly #COST = { ln: '14', r: '8', p: '1' };

  /**
   * Reads this class's hashes in a {@link PhcPasswordHasher}, which verifies them, asks for a rehash and exports
   * them as `$scrypt$ln=14,r=8,p=1$<salt>$<hash>`. Passwords are not normalized.
   *
   * ```typescript
   * const hasher = new PhcPasswordHasher({ legacy: [ScryptPasswordHasher.format] });
   * ```
   */
  static readonly format: LegacyPasswordFormat = {
    name: 'scrypt-basic',
    normalization: 'none',
    matches: stored => ScryptPasswordHasher.#parse(stored) !== undefined,
    toStandard: stored =>
      PhcString.format({ id: 'scrypt', params: ScryptPasswordHasher.#COST, salt: Buffer.alloc(0), hash: Buffer.alloc(0), ...ScryptPasswordHasher.#parse(stored) }),
  };

  /**
   * Hashes a password with a fresh random salt
   *
   * @param password The password
   * @returns `scrypt$<salt base64>$<hash base64>`
   */
  async hash(password: string): Promise<string> {
    const salt = randomBytes(ScryptPasswordHasher.#SALT_LENGTH);
    const derived = await ScryptPasswordHasher.#scrypt(password, salt, ScryptPasswordHasher.#KEY_LENGTH);

    return [ScryptPasswordHasher.#PREFIX, salt.toString('base64'), derived.toString('base64')].join('$');
  }

  /**
   * Checks a password against a hash produced by {@link ScryptPasswordHasher.hash}, in constant time
   *
   * The key is derived with the length of the stored hash.
   *
   * @param password The presented password
   * @param stored The stored hash
   * @returns Whether the password matches; `false` for a malformed hash
   */
  async verify(password: string, stored: string): Promise<boolean> {
    const parts = ScryptPasswordHasher.#parse(stored);

    return parts
      ? ScryptPasswordHasher.#scrypt(password, parts.salt, parts.hash.length).then(
          derived => timingSafeEqual(derived, parts.hash),
          () => false,
        )
      : false;
  }

  /**
   * Splits a stored hash into its salt and hash, `undefined` when it is not `scrypt$<salt>$<hash>` with non-empty base64 parts
   */
  static #parse(stored: string): { salt: Buffer; hash: Buffer } | undefined {
    const [prefix, ...encoded] = typeof stored === 'string' ? stored.split('$') : [];
    const valid =
      prefix === ScryptPasswordHasher.#PREFIX && encoded.length === 2 && encoded.every(part => ScryptPasswordHasher.#BASE64.test(part));
    const [salt, hash] = valid ? encoded.map(part => Buffer.from(part, 'base64')) : [];

    return salt?.length && hash?.length ? { salt, hash } : undefined;
  }
}
