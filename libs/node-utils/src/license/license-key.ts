import { createPublicKey, generateKeyPairSync, type KeyObject, sign, verify } from 'node:crypto';

import { asyncScheduler, catchError, concatMap, defer, ignoreElements, interval, type Observable, of, type SchedulerLike, take } from 'rxjs';

import { LicenseError } from './license-error';

/** The fields every license payload has, both in seconds since the Unix epoch (like JWT `exp` / `iat`) */
export interface LicenseTerms {
  /** The license is valid before this moment, in seconds since the epoch */
  validUntil: number;
  /** When the license was issued, in seconds since the epoch */
  issuedAt: number;
}

/** How {@link LicenseKey.verify} checks a key */
export interface LicenseVerifyOptions<T extends LicenseTerms> {
  /** Ed25519 public keys a license may be signed with: the raw 32 bytes, base64url */
  trustedKeys: readonly string[];
  /**
   * Reads the signed payload (parsed JSON, `validUntil` and `issuedAt` already checked) into `T`, or throws. Runs
   * only after the signature verified; its error message becomes the `invalid-payload` message.
   */
  parse(payload: LicenseTerms & Record<string, unknown>): T;
  /** The current time in ms since the epoch; `Date.now()` when left out */
  now?: number;
}

/** A newly generated signing key pair (see {@link LicenseKey.generateKeyPair}) */
export interface LicenseKeyPair {
  /** Raw 32-byte Ed25519 public key, base64url: an entry of {@link LicenseVerifyOptions.trustedKeys} */
  publicKey: string;
  /** PKCS#8 PEM; keep it secret */
  privateKey: string;
}

/**
 * Offline license keys: `base64url(payload).base64url(signature)`, the payload being JSON and the signature Ed25519
 * over its bytes. Verified with public keys only (shipped with the app), so no license server is needed.
 *
 * The payload's shape is the caller's: it always has {@link LicenseTerms} (`validUntil`, `issuedAt`) and whatever
 * the caller's `parse` reads from the rest.
 *
 * ```typescript
 * import { LicenseKey } from '@telperion/node-utils/license';
 *
 * // Vendor side, once: keep the private key secret, ship the public key with the app
 * const { publicKey, privateKey } = LicenseKey.generateKeyPair();
 * const key = LicenseKey.sign({ customer: 'Acme', issuedAt: 1_790_000_000, validUntil: 1_830_000_000 }, privateKey);
 *
 * // App side
 * const license = LicenseKey.verify(process.env.LICENSE_KEY, { trustedKeys: [publicKey], parse: payload => payload });
 * ```
 */
export class LicenseKey {
  static readonly #SEGMENT = /^[A-Za-z0-9_-]+$/;

  /** Length of an Ed25519 signature in bytes */
  static readonly #SIGNATURE_LENGTH = 64;

  /** The two segments of a key, or `malformed` */
  static #segments(licenseKey: string | undefined): { payload: Buffer; signature: Buffer } {
    const parts = (licenseKey ?? '').trim().split('.');
    const [payload = '', signature = ''] = parts;
    const wellFormed = parts.length === 2 && [payload, signature].every((part) => LicenseKey.#SEGMENT.test(part));
    const bytes = { payload: Buffer.from(payload, 'base64url'), signature: Buffer.from(signature, 'base64url') };

    if (!wellFormed || bytes.signature.length !== LicenseKey.#SIGNATURE_LENGTH) {
      throw new LicenseError('malformed', 'The license key is missing or not in the form <payload>.<signature>');
    }

    return bytes;
  }

  static #publicKey(trusted: string): KeyObject {
    return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: trusted }, format: 'jwk' });
  }

  static #assertSigned(payload: Buffer, signature: Buffer, trustedKeys: readonly string[]): void {
    if (!trustedKeys.some((key) => verify(null, payload, LicenseKey.#publicKey(key), signature))) {
      throw new LicenseError('untrusted', 'The license key is not signed by a trusted key (tampered, or issued for another build)');
    }
  }

  /** The payload as JSON with numeric `validUntil` / `issuedAt`, or `invalid-payload` */
  static #terms(payload: Buffer): LicenseTerms & Record<string, unknown> {
    const terms = LicenseKey.#tryOr(
      () => JSON.parse(payload.toString('utf8')) as Partial<LicenseTerms> | null,
      () => null,
    );

    if (typeof terms !== 'object' || terms === null || ![terms.validUntil, terms.issuedAt].every(Number.isFinite)) {
      throw new LicenseError('invalid-payload', 'The license payload must be a JSON object with numeric validUntil and issuedAt');
    }

    return terms as LicenseTerms & Record<string, unknown>;
  }

  static #assertCurrent({ validUntil }: LicenseTerms, now: number): void {
    if (validUntil * 1000 <= now) {
      throw new LicenseError('expired', `The license expired on ${new Date(validUntil * 1000).toISOString()}`);
    }
  }

  static #tryOr<T>(attempt: () => T, fallback: (error: unknown) => T): T {
    try {
      return attempt();
    } catch (error) {
      return fallback(error);
    }
  }

  /**
   * Verifies a license key and returns its payload as `options.parse` reads it
   *
   * @param licenseKey The key, e.g. an environment variable; surrounding whitespace is ignored
   * @throws LicenseError when the key is malformed, not signed by a trusted key, has an invalid payload or expired
   */
  static verify<T extends LicenseTerms>(licenseKey: string | undefined, { trustedKeys, parse, now = Date.now() }: LicenseVerifyOptions<T>): T {
    const { payload, signature } = LicenseKey.#segments(licenseKey);
    LicenseKey.#assertSigned(payload, signature, trustedKeys);

    const terms = LicenseKey.#terms(payload);
    LicenseKey.#assertCurrent(terms, now);

    return LicenseKey.#tryOr(
      () => parse(terms),
      (error) => {
        throw new LicenseError('invalid-payload', `The license payload is invalid: ${error instanceof Error ? error.message : String(error)}`);
      },
    );
  }

  /**
   * Verifies the key again every `every` ms (e.g. daily) and emits the first {@link LicenseError}, then completes.
   * A long-running process notices an expired license this way; "now" is the scheduler's time.
   *
   * @param licenseKey The key to verify
   * @param options As for {@link LicenseKey.verify}, without `now`
   * @param every Milliseconds between two checks; the first check runs after one interval
   * @param scheduler Schedules the checks and gives the time
   */
  static recheck<T extends LicenseTerms>(
    licenseKey: string | undefined,
    options: Omit<LicenseVerifyOptions<T>, 'now'>,
    every: number,
    scheduler: SchedulerLike = asyncScheduler,
  ): Observable<LicenseError> {
    return interval(every, scheduler).pipe(
      concatMap(() =>
        defer(() => of(LicenseKey.verify(licenseKey, { ...options, now: scheduler.now() }))).pipe(
          ignoreElements(),
          catchError((error: LicenseError) => of(error)),
        ),
      ),
      take(1),
    );
  }

  /**
   * Signs a payload into a license key (vendor side, development licenses and tests)
   *
   * @param payload The license terms and any other JSON fields
   * @param privateKey An Ed25519 private key: PKCS#8 PEM or a `KeyObject`
   */
  static sign<T extends LicenseTerms>(payload: T, privateKey: string | KeyObject): string {
    const bytes = Buffer.from(JSON.stringify(payload), 'utf8');
    const signature = sign(null, bytes, privateKey);

    return `${bytes.toString('base64url')}.${signature.toString('base64url')}`;
  }

  /** A new Ed25519 key pair for signing licenses */
  static generateKeyPair(): LicenseKeyPair {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');

    return {
      publicKey: publicKey.export({ format: 'jwk' }).x as string,
      privateKey: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
    };
  }
}
