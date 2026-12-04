import type { InjectionToken } from '@nestjs/common';

/**
 * How a {@link createBearerTokenGuard} answers while no token is configured:
 *
 * - `'not-found'`: **404**, as if the route did not exist
 * - `'unauthorized'`: **401**, like a wrong token
 */
export type BearerTokenGuardWhenUnset = 'not-found' | 'unauthorized';

/**
 * Options of {@link createBearerTokenGuard}
 */
export interface BearerTokenGuardOptions<Deps extends unknown[] = unknown[]> {
  /**
   * Reads the token requests must present, once when the guard is created, from the providers listed in `inject`.
   * An unset or empty token closes the route (see `whenUnset`).
   */
  token: (...deps: Deps) => string | null | undefined;

  /**
   * Providers handed to `token`, e.g. `[ConfigService]`
   *
   * @default []
   */
  inject?: InjectionToken[];

  /**
   * How the route answers while no token is configured, see {@link BearerTokenGuardWhenUnset}
   *
   * @default 'not-found'
   */
  whenUnset?: BearerTokenGuardWhenUnset;

  /**
   * The message of the 401 answer for a missing or wrong token
   *
   * @default 'Unauthorized'
   */
  unauthorizedMessage?: string;
}
