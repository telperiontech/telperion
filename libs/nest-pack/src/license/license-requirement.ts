import type { LicenseTerms, LicenseWatchOptions } from '@telperion/node-utils/license';

/**
 * What a service needs to run under an offline license (see `LicenseGate.run`): the key, whether one is required, and
 * how to verify it (`trustedKeys`, `parse`, the `grace` period, and the re-check timer `recheckEvery` / `scheduler`).
 */
export interface LicenseRequirement<T extends LicenseTerms> extends LicenseWatchOptions<T> {
  /** The license key, e.g. from `LICENSE_KEY`; unset or blank is no key */
  key: string | undefined;
  /** Whether the service refuses to run without a key. A key that is set is verified either way. */
  required: boolean;
  /** Names the licensee for the log, e.g. the customer */
  licensee(license: T): string;
}

/** What `LicenseGate.run` starts and stops: a Nest application or application context, for instance */
export interface LicensedApp {
  close(): Promise<void>;
}

/** Where `LicenseGate.run` reports its verdicts: Nest's `Logger` fits */
export interface LicenseLogger {
  log(message: string): void;
  /** Reports a license in its grace period; `log` when left out */
  warn?(message: string): void;
  fatal(message: string): void;
}
