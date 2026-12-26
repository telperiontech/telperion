import { Logger } from '@nestjs/common';
import { LicenseError, type LicenseStatus, type LicenseTerms, LicenseWatch } from '@telperion/node-utils/license';
import { concatMap, filter, firstValueFrom, map, type Observable, of, shareReplay, take, tap } from 'rxjs';

import type { LicensedApp, LicenseLogger, LicenseRequirement } from './license-requirement';
import type { LicenseVerdict } from './license-verdict';

/**
 * #### License Gate
 *
 * Runs a service only while its offline license allows it, with `LicenseWatch` of `@telperion/node-utils/license`:
 *
 * - the key is verified before the service starts; a refusal is logged as fatal and thrown as the key's
 *   `LicenseError` (so the process, e.g. its container, stops), and the service is never started
 * - without a key, the service starts only when the requirement does not require one (`required: false`); a key that
 *   is set is always verified
 * - while the service runs, the key is verified again on the watch's timer (`recheckEvery`, one hour by default); on
 *   the first refusal (e.g. the license expired) the service is closed and `process.exitCode` is set to 1
 * - with a `grace` period the service still starts and runs for that long after the end of the license, with a warning
 *   that says when it stops
 *
 * The log names the licensee and the end of the license, never the key itself.
 *
 * * * *
 * Example:
 * ```typescript
 * // main.ts
 * import { bootstrapService } from '@telperion/nest-pack/bootstrap';
 * import { LicenseGate } from '@telperion/nest-pack/license';
 *
 * await LicenseGate.run(() => bootstrapService(AppModule, options), {
 *   key: process.env['LICENSE_KEY'],
 *   required: process.env['DEPLOYMENT'] === 'on-premise',
 *   trustedKeys: [VENDOR_PUBLIC_KEY],
 *   parse: payload => ({ ...payload, customer: String(payload['customer']) }),
 *   licensee: ({ customer }) => customer,
 * });
 * ```
 * * * *
 */
export class LicenseGate {
  /** The refusal when a key is required and none is set */
  static readonly MISSING = new LicenseError('malformed', 'This installation requires a license key, and none is set');

  /**
   * Why a service may not run under `status`, or `null` when it may
   *
   * @param status The status of the service's key
   * @param required Whether a key is required
   */
  static refusal<T extends LicenseTerms>(status: LicenseStatus<T>, required: boolean): LicenseError | null {
    return status.error ?? (required && status.state === 'missing' ? LicenseGate.MISSING : null);
  }

  /**
   * The verdicts on a requirement's key: at once, and again whenever a re-check changes it (e.g. on expiry)
   *
   * @param requirement The key, whether one is required, and how to verify it
   */
  static verdicts<T extends LicenseTerms>(requirement: LicenseRequirement<T>): Observable<LicenseVerdict<T>> {
    return LicenseWatch.watch(of(requirement.key), requirement).pipe(
      map(status => ({ status, refusal: LicenseGate.refusal(status, requirement.required) })),
    );
  }

  /**
   * One line for the log about a verdict, without the key
   *
   * @param verdict The verdict
   * @param licensee Names the licensee of a license
   */
  static describe<T extends LicenseTerms>({ status, refusal }: LicenseVerdict<T>, licensee: (license: T) => string): string {
    const refused = (error: LicenseError, expired: T | null) =>
      [`License refused (${error.problem}): ${error.message}`, ...[expired].filter(license => license !== null).map(license => `licensed to ${licensee(license)}`)].join(', ');

    switch (status.state) {
      case 'invalid':
        return refused(status.error, status.expiredLicense);
      case 'missing':
        return refusal ? refused(refusal, null) : 'No license key: running without a license (none is required)';
      case 'grace':
        return `The license of ${licensee(status.license)} ended on ${LicenseGate.#date(status.license.validUntil)}: the service stops on ${LicenseGate.#date(status.graceUntil)}`;
      case 'valid':
        return `Licensed to ${licensee(status.license)} until ${LicenseGate.#date(status.license.validUntil)}`;
    }
  }

  /**
   * Starts a service under a license and keeps it running only while the license allows it
   *
   * @param start Starts the service, e.g. `() => bootstrapService(AppModule, options)`; not called when refused
   * @param requirement The key, whether one is required, and how to verify it
   * @param logger Where verdicts are reported (default: a Nest `Logger` with the context `License`)
   * @returns The started service
   * @throws LicenseError when the license refuses the service at start
   */
  static async run<A extends LicensedApp, T extends LicenseTerms>(
    start: () => Promise<A>,
    requirement: LicenseRequirement<T>,
    logger: LicenseLogger = new Logger('License'),
  ): Promise<A> {
    const verdicts = LicenseGate.verdicts(requirement).pipe(
      tap(verdict => LicenseGate.#reporter(verdict, logger).call(logger, LicenseGate.describe(verdict, requirement.licensee))),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    const refusals = verdicts.pipe(
      map(({ refusal }) => refusal),
      filter(refusal => refusal !== null),
      take(1),
    );

    // The first verdict is there at once: a refusal throws before anything starts
    await firstValueFrom(verdicts.pipe(map(LicenseGate.#admit)));

    const app = await start();

    refusals.pipe(concatMap(() => app.close())).subscribe(() => {
      process.exitCode = 1;
    });

    return app;
  }

  /** How loud a verdict is: a refusal is fatal, a grace period a warning */
  static #reporter<T extends LicenseTerms>({ status, refusal }: LicenseVerdict<T>, { log, warn = log, fatal }: LicenseLogger): LicenseLogger['log'] {
    return refusal ? fatal : { valid: log, missing: log, invalid: fatal, grace: warn }[status.state];
  }

  /** An end in seconds since the epoch, as an ISO date */
  static #date(end: number): string {
    return new Date(end * 1000).toISOString();
  }

  /** Lets a verdict through, or throws its refusal */
  static #admit<T extends LicenseTerms>({ refusal }: LicenseVerdict<T>): void {
    if (refusal) {
      throw refusal;
    }
  }
}
