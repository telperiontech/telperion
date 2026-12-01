import { createHmac } from 'node:crypto';

import { safeEqual } from '@telperion/node-utils/crypto/safe-equal';

/**
 * A key of an {@link HmacSeal}: at least 32 bytes, as bytes or a string (UTF-8)
 */
export type HmacSealKey = string | Buffer | Uint8Array;

/**
 * Options of {@link HmacSeal.seal}
 */
export interface HmacSealOptions {
  /**
   * Milliseconds the sealed value stays valid; without it, it never expires
   */
  expiresIn?: number;
}

/**
 * What a sealed value carries: the value, and its expiry in seconds since the epoch
 */
interface Envelope {
  v: unknown;
  exp?: number;
}

/**
 * Signs JSON values with HMAC-SHA256, so they can travel through untrusted hands (a cookie, a hidden form field,
 * a URL) and come back unaltered, e.g. a pending authorization request between the login form and its submission.
 *
 * **The value is signed, not encrypted: anyone holding the sealed string can read it.** Don't seal secrets;
 * encrypt them with `AesGcmCipher` instead.
 *
 * Format: `base64url(json).base64url(hmac)`, where the JSON holds the value and its expiry (`exp`, seconds).
 *
 * - **Expiry**: `seal(value, { expiresIn })` sets it; `open` returns `null` once it passed.
 * - **Key rotation**: pass several keys. `seal` signs with the first one, `open` accepts any of them.
 * - **Tampering**: `open` returns `null` for anything it did not seal, compared in constant time.
 *
 * ```typescript
 * import { deriveKey, HmacSeal } from '@telperion/node-utils/crypto';
 * import { minutes } from '@telperion/js-utils/time';
 *
 * const seal = new HmacSeal(deriveKey(process.env.APP_SECRET!, 'myapp pending-authorization'));
 *
 * const sealed = seal.seal({ clientId, redirectUri, state }, { expiresIn: minutes(10) });
 * const pending = seal.open<PendingAuthorization>(request.cookies.pending); // null when altered or expired
 * ```
 */
export class HmacSeal {
  /**
   * Minimum key length in bytes
   */
  static readonly MIN_KEY_LENGTH = 32;

  static readonly #BASE64URL = /^[A-Za-z0-9_-]+$/;

  readonly #keys: readonly Buffer[];

  /**
   * @param keys A key of at least 32 bytes, or several for rotation: the first one seals, all of them open.
   *   Derive keys from a configured secret with `deriveKey`.
   * @throws RangeError when no key is given or a key is shorter than 32 bytes
   */
  constructor(keys: HmacSealKey | readonly HmacSealKey[]) {
    const list = (typeof keys === 'string' || keys instanceof Uint8Array ? [keys] : keys).map(key => Buffer.from(key));

    if (list.length === 0 || list.some(key => key.length < HmacSeal.MIN_KEY_LENGTH)) {
      throw new RangeError(`HmacSeal needs one or more keys of at least ${HmacSeal.MIN_KEY_LENGTH} bytes`);
    }

    this.#keys = list;
  }

  /**
   * Signs a value with the first key
   *
   * @param value A JSON-serializable value; it is readable by anyone, so it must not be a secret
   * @param options When the sealed value expires
   * @returns `base64url(json).base64url(hmac)`
   */
  seal(value: unknown, { expiresIn }: HmacSealOptions = {}): string {
    const envelope: Envelope = expiresIn === undefined ? { v: value } : { v: value, exp: Math.floor((Date.now() + expiresIn) / 1000) };
    const payload = Buffer.from(JSON.stringify(envelope)).toString('base64url');

    return `${payload}.${HmacSeal.#sign(payload, this.#keys[0]!).toString('base64url')}`;
  }

  /**
   * Returns the sealed value when one of the keys signed it and it has not expired
   *
   * @param sealed A string from {@link HmacSeal.seal}, or nothing (e.g. a missing cookie)
   * @returns The value, or `null` when it is missing, malformed, altered, signed with another key or expired
   */
  open<T>(sealed: string | null | undefined): T | null {
    const [payload, signature, ...rest] = typeof sealed === 'string' ? sealed.split('.') : [];
    const wellFormed = !!payload && !!signature && rest.length === 0 && [payload, signature].every(part => HmacSeal.#BASE64URL.test(part));
    const given = wellFormed ? Buffer.from(signature!, 'base64url') : undefined;
    const signed = !!given && this.#keys.some(key => safeEqual(given, HmacSeal.#sign(payload!, key)));
    const envelope = signed ? HmacSeal.#parse(payload!) : undefined;

    return envelope && (envelope.exp === undefined || envelope.exp > Date.now() / 1000) ? (envelope.v as T) : null;
  }

  static #sign(payload: string, key: Buffer): Buffer {
    return createHmac('sha256', key).update(payload).digest();
  }

  /**
   * The envelope in a signed payload; `undefined` when it is not one (e.g. sealed by other code with the same key)
   */
  static #parse(payload: string): Envelope | undefined {
    try {
      const parsed: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      const envelope = typeof parsed === 'object' && parsed !== null && 'v' in parsed ? (parsed as Envelope) : undefined;

      return envelope && (envelope.exp === undefined || typeof envelope.exp === 'number') ? envelope : undefined;
    } catch {
      return undefined;
    }
  }
}
