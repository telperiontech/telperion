import { days } from '@telperion/js-utils/time/days';
import { hours } from '@telperion/js-utils/time/hours';
import { importPKCS8, SignJWT } from 'jose';
import { asyncScheduler, concat, defer, from, NEVER, type Observable, ReplaySubject, type SchedulerLike, share, takeUntil, timer } from 'rxjs';

/** Who signs a client secret JWT, for whom, and with which key */
export interface ClientSecretJwtOptions {
  /** The JWT's `iss`, e.g. Apple's team id */
  issuer: string;
  /** The JWT's `sub`: the client id the secret goes with, e.g. Apple's Services ID */
  subject: string;
  /** The JWT's `aud`: the provider, e.g. `https://appleid.apple.com` */
  audience: string;
  /** The signing key's id: the JWT header's `kid` */
  keyId: string;
  /**
   * The PKCS #8 private key as PEM (`-----BEGIN PRIVATE KEY-----`, e.g. Apple's `.p8` file), with real or `\n`-escaped
   * line breaks, or that PEM base64-encoded: the forms an environment variable or a secret store holds it in
   */
  privateKey: string;
  /**
   * The JWS algorithm the key signs with
   *
   * @default 'ES256'
   */
  algorithm?: string;
  /**
   * Milliseconds one secret is valid (`exp` - `iat`); providers set a maximum, e.g. six months at Apple
   *
   * @default one day
   */
  lifetime?: number;
  /**
   * Milliseconds before its expiry a secret is replaced by a new one, so a secret in use always has at least this long
   * left. Must be more than 0 and less than {@link lifetime}.
   *
   * @default twelve hours
   */
  renewBefore?: number;
  /** Gives the time and schedules the renewals; `asyncScheduler` by default */
  scheduler?: SchedulerLike;
}

/**
 * A client secret that is a JWT the client signs itself, as some providers require instead of a fixed secret (Sign in
 * with Apple does): `iss`, `sub`, `aud`, `iat` and `exp`, with the key's id as the header's `kid`, signed with ES256 by
 * default.
 *
 * {@link ClientSecretJwt.renewed} gives the current secret as an Observable that plugs into
 * `OidcRelyingParty`'s `clientSecret`: each request gets a secret with at least `renewBefore` left, signed again
 * when the last one gets older than that.
 *
 * Needs `jose` 6 and `rxjs` 7 (optional peer dependencies).
 *
 * ```typescript
 * import { ClientSecretJwt, OidcRelyingParty } from '@telperion/node-utils/oidc';
 *
 * // Sign in with Apple
 * const rp = new OidcRelyingParty({
 *   issuerUrl: 'https://appleid.apple.com',
 *   clientId: env.APPLE_SERVICES_ID,
 *   clientSecret: ClientSecretJwt.renewed({
 *     issuer: env.APPLE_TEAM_ID,
 *     subject: env.APPLE_SERVICES_ID,
 *     audience: 'https://appleid.apple.com',
 *     keyId: env.APPLE_KEY_ID,
 *     privateKey: env.APPLE_PRIVATE_KEY,
 *   }),
 *   clientAuth: 'client_secret_post',
 *   authorizationParams: { response_mode: 'form_post' },
 *   // ...
 * });
 * ```
 */
export class ClientSecretJwt {
  /** The default lifetime of one secret: one day */
  static readonly LIFETIME = days(1);

  /** The default time before expiry a secret is replaced: twelve hours */
  static readonly RENEW_BEFORE = hours(12);

  /**
   * The current secret: a subscription gets the last signed secret while it has more than `renewBefore` left, or a
   * newly signed one, then completes when that secret is due for renewal. All subscribers share the signing. A key
   * that cannot sign errors the subscriptions of that attempt; the next subscription tries again.
   *
   * @param options The claims, the key, the lifetime and when to renew
   * @throws RangeError when `renewBefore` is not more than 0 and less than `lifetime`
   */
  static renewed(options: ClientSecretJwtOptions): Observable<string> {
    const { lifetime = ClientSecretJwt.LIFETIME, renewBefore = ClientSecretJwt.RENEW_BEFORE, scheduler = asyncScheduler } = options;

    if (!(renewBefore > 0 && renewBefore < lifetime)) {
      throw new RangeError(`renewBefore (${renewBefore} ms) must be more than 0 and less than lifetime (${lifetime} ms)`);
    }

    // One signed secret, kept open until it is due for renewal; its completion resets the share, so the next
    // subscription signs again.
    return defer(() => concat(from(ClientSecretJwt.sign(options, scheduler.now())), NEVER)).pipe(
      takeUntil(timer(lifetime - renewBefore, scheduler)),
      share({ connector: () => new ReplaySubject<string>(1), resetOnError: true, resetOnComplete: true, resetOnRefCountZero: false }),
    );
  }

  /**
   * One secret, issued at `now`
   *
   * @param options The claims, the key and the lifetime (`renewBefore` and `scheduler` don't apply)
   * @param now The issue time in milliseconds
   */
  static async sign(options: ClientSecretJwtOptions, now = Date.now()): Promise<string> {
    const { issuer, subject, audience, keyId, privateKey, algorithm = 'ES256', lifetime = ClientSecretJwt.LIFETIME } = options;
    const key = await importPKCS8(ClientSecretJwt.#pem(privateKey), algorithm);

    return new SignJWT({})
      .setProtectedHeader({ alg: algorithm, kid: keyId })
      .setIssuer(issuer)
      .setSubject(subject)
      .setAudience(audience)
      .setIssuedAt(Math.floor(now / 1000))
      .setExpirationTime(Math.floor((now + lifetime) / 1000))
      .sign(key);
  }

  /** The key as PEM with real line breaks, from any of the forms {@link ClientSecretJwtOptions.privateKey} accepts */
  static #pem(value: string): string {
    const text = value.includes('-----BEGIN') ? value : Buffer.from(value.trim(), 'base64').toString('utf8');

    return text.replaceAll('\\n', '\n').trim();
  }
}
