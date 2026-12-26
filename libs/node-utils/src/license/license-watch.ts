import { asyncScheduler, concat, distinctUntilChanged, interval, map, type Observable, of, type SchedulerLike, switchMap, takeWhile } from 'rxjs';

import { LicenseError } from './license-error';
import { LicenseKey, type LicenseTerms, type LicenseVerifyOptions } from './license-key';

/**
 * Where a license key stands:
 * - `valid`: it verifies; `license` is what `parse` read
 * - `grace`: it ended, but less than {@link LicenseStatusOptions.grace} ago: the app still works until `graceUntil`
 *   (seconds since the epoch, like `validUntil`). Only with the `grace` option.
 * - `missing`: no key (`null`, `undefined` or blank)
 * - `invalid`: it does not verify; `error` says why (`expired` once a valid license, and its grace period, ran out).
 *   `expiredLicense` is then the license that ended, to say whose it was and when it ended; it is `null` for every
 *   other problem, and when `parse` cannot read it. It grants nothing: `license` stays `null`.
 */
export type LicenseStatus<T extends LicenseTerms> =
  | { state: 'valid'; license: T; error: null }
  | { state: 'grace'; license: T; graceUntil: number; error: null }
  | { state: 'missing'; license: null; error: null }
  | { state: 'invalid'; license: null; error: LicenseError; expiredLicense: T | null };

/** How {@link LicenseWatch.status} reads a key */
export interface LicenseStatusOptions<T extends LicenseTerms> extends LicenseVerifyOptions<T> {
  /**
   * Milliseconds an ended license keeps working, in the state `grace`; `LicenseKey.verify` knows no grace period
   *
   * @default 0, no grace period
   */
  grace?: number;
}

/** How {@link LicenseWatch.watch} verifies and re-checks keys */
export interface LicenseWatchOptions<T extends LicenseTerms> extends Omit<LicenseStatusOptions<T>, 'now'> {
  /**
   * Milliseconds between two checks of a working key, so a license that expires while running is noticed
   *
   * @default one hour
   */
  recheckEvery?: number;
  /** Schedules the re-checks and gives the time; `asyncScheduler` by default */
  scheduler?: SchedulerLike;
}

/**
 * Live license status: verifies license keys as they change and re-checks a working one on a timer, so a long-running
 * process notices a new, removed or expired license without a restart. Builds on {@link LicenseKey}.
 *
 * ```typescript
 * import { LicenseWatch } from '@telperion/node-utils/license';
 * import { PgNotifications } from '@telperion/node-utils/pg';
 *
 * // The stored key, read again on every `NOTIFY licenses`
 * const keys$ = notifications.liveQuery('licenses', () => licenses.findOneBy({ id: 1 })).pipe(map(row => row?.licenseKey));
 *
 * LicenseWatch.watch(keys$, { trustedKeys, parse: payload => payload }).subscribe(status => {
 *   // { state: 'valid', license } | { state: 'missing' } | { state: 'invalid', error, expiredLicense }
 * });
 *
 * // Two more weeks after the end, as { state: 'grace', license, graceUntil }
 * LicenseWatch.watch(keys$, { trustedKeys, parse: payload => payload, grace: days(14) });
 * ```
 */
export class LicenseWatch {
  /** The default re-check interval: one hour */
  static readonly RECHECK_EVERY = 60 * 60 * 1000;

  /**
   * The status of a key now; never throws
   *
   * @param licenseKey The key; `null`, `undefined` or blank is `missing`
   * @param options As for {@link LicenseKey.verify}, and the grace period
   */
  static status<T extends LicenseTerms>(licenseKey: string | null | undefined, options: LicenseStatusOptions<T>): LicenseStatus<T> {
    return [LicenseWatch.#key(licenseKey)].filter(key => key !== undefined).map(key => LicenseWatch.#verified(key, options))[0] ?? LicenseWatch.#MISSING;
  }

  /**
   * The status of the latest key of `keys`: emitted for each new key, and again when a re-check finds that its
   * license ended or its grace period ran out. Equal statuses in a row are emitted once; a key equal to the previous one (after
   * trimming) is not verified again.
   *
   * @param keys The current key, e.g. from an environment variable (`of(key)`) or a live database query
   * @param options How to verify keys, how often to re-check them and on which scheduler
   */
  static watch<T extends LicenseTerms>(keys: Observable<string | null | undefined>, options: LicenseWatchOptions<T>): Observable<LicenseStatus<T>> {
    const { recheckEvery = LicenseWatch.RECHECK_EVERY, scheduler = asyncScheduler, ...verify } = options;

    return keys.pipe(
      map(LicenseWatch.#key),
      distinctUntilChanged(),
      switchMap(key =>
        concat(of(0), interval(recheckEvery, scheduler)).pipe(
          map(() => LicenseWatch.status(key, { ...verify, now: scheduler.now() })),
          // A key that does not verify now never will: stop re-checking it
          takeWhile(status => status.license !== null, true),
          distinctUntilChanged(LicenseWatch.#same),
        ),
      ),
    );
  }

  /** As of this moment no license has ended: only the signature and the payload count */
  static readonly #BEFORE_ANY_END = -Infinity;

  static readonly #MISSING = { state: 'missing', license: null, error: null } as const;

  /** The key trimmed, `undefined` when there is none */
  static #key(licenseKey: string | null | undefined): string | undefined {
    return licenseKey?.trim() || undefined;
  }

  /** The status of a key: valid now, or valid `grace` ms ago, or refused */
  static #verified<T extends LicenseTerms>(key: string, { grace = 0, now = Date.now(), ...verify }: LicenseStatusOptions<T>): LicenseStatus<T> {
    const valid = LicenseWatch.#asOf(key, { ...verify, now });

    if (valid.error === null) {
      return { state: 'valid', ...valid };
    }

    const extended = LicenseWatch.#asOf(key, { ...verify, now: now - grace });

    return extended.error === null
      ? { state: 'grace', ...extended, graceUntil: extended.license.validUntil + grace / 1000 }
      : { state: 'invalid', ...extended, expiredLicense: LicenseWatch.#asOf(key, { ...verify, now: LicenseWatch.#BEFORE_ANY_END }).license };
  }

  /** What a key verifies to as of `now`: its license, or why it is refused */
  static #asOf<T extends LicenseTerms>(
    key: string,
    options: LicenseVerifyOptions<T>,
  ): { license: T; error: null } | { license: null; error: LicenseError } {
    try {
      return { license: LicenseKey.verify(key, options), error: null };
    } catch (error) {
      return { license: null, error: error as LicenseError };
    }
  }

  /** Whether two statuses of one key say the same */
  static #same<T extends LicenseTerms>(previous: LicenseStatus<T>, current: LicenseStatus<T>): boolean {
    return previous.state === current.state && previous.error?.problem === current.error?.problem;
  }
}
