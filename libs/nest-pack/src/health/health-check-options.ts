import type { InjectionToken, NestMiddleware, Type } from '@nestjs/common';

import type { InjectedDependencies } from '../access/access-guard-options';

/**
 * The checks of a health check by name, e.g. `{ database: () => db.query('SELECT 1'), redis: () => redis.ping() }`.
 * A check passes when it returns or its promise resolves, whatever the value, and fails when it throws or rejects
 */
export type HealthChecks<Name extends string = string> = Readonly<Record<Name, () => unknown>>;

/**
 * How a service is: every check passes (`ok`), only optional ones fail (`degraded`) or a required one fails (`error`)
 */
export type HealthStatus = 'ok' | 'degraded' | 'error';

/**
 * The answer of a health check. It is public, so it names the failing checks and never says why they fail
 */
export interface HealthReport {
  status: HealthStatus;
  /** The names of the failing checks, in the order they were declared */
  failing: string[];
}

/**
 * Options of {@link createHealthCheck}
 */
export interface HealthCheckOptions<Name extends string, Tokens extends readonly InjectionToken[]> {
  /**
   * Providers `checks` receives, like `inject` of a factory provider
   */
  inject?: Tokens;

  /**
   * The checks by name. Called once, when the app creates the middleware
   *
   * @param dependencies The instances of the `inject` tokens
   */
  checks: (...dependencies: InjectedDependencies<Tokens>) => HealthChecks<Name>;

  /**
   * The checks the service works without, e.g. a cache or an analytics database: their failure alone answers **200**
   * with `degraded`. Every other check is required
   *
   * @default none
   */
  optional?: readonly NoInfer<Name>[];

  /**
   * How long, in milliseconds, a check may take before it counts as failing. Keep it below the timeout of whoever asks
   *
   * @default 3000
   */
  timeout?: number;

  /**
   * The path the health check answers
   *
   * @default '/health'
   */
  path?: string;
}

/**
 * The middleware class {@link createHealthCheck} returns
 */
export type HealthCheckType = Type<NestMiddleware>;
