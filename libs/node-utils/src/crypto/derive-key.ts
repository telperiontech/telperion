import { hkdfSync } from 'node:crypto';

/**
 * Options of {@link deriveKey}
 */
export interface DeriveKeyOptions {
  /**
   * Key length in bytes
   *
   * @default 32
   */
  length?: number;

  /**
   * HKDF salt; optional, because the secret is expected to be random already
   *
   * @default no salt (an empty buffer)
   */
  salt?: string | Buffer | Uint8Array;
}

/**
 * Derives a key for one purpose from a secret, with HKDF-SHA256
 *
 * Use it to get several independent keys from one configured secret, e.g. one for sealing cookies and one
 * for encrypting tokens: a key derived for one purpose reveals nothing about the secret or the other keys.
 * The same secret and purpose always give the same key.
 *
 * The secret must be random and long enough (e.g. 32 random bytes); HKDF does not strengthen a weak
 * password. For passwords use `ScryptPasswordHasher`.
 *
 * ```typescript
 * import { AesGcmCipher, deriveKey, HmacSeal } from '@telperion/node-utils/crypto';
 *
 * const seal = new HmacSeal(deriveKey(process.env.APP_SECRET!, 'myapp pending-authorization'));
 * const cipher = new AesGcmCipher(deriveKey(process.env.APP_SECRET!, 'myapp refresh-token'));
 *
 * // From a private key
 * deriveKey(privateKey.export({ format: 'der', type: 'pkcs8' }), 'myapp csrf');
 * ```
 *
 * @param secret Input key material: a random secret
 * @param purpose What the key is for (HKDF `info`); a different purpose gives an unrelated key
 * @param options Key length and salt
 * @returns The derived key
 */
export function deriveKey(secret: string | Buffer | Uint8Array, purpose: string, { length = 32, salt = Buffer.alloc(0) }: DeriveKeyOptions = {}): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, salt, purpose, length));
}
