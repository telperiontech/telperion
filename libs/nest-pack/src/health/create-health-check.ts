import { Injectable, type InjectionToken, Logger, type NestMiddleware } from '@nestjs/common';
import { describeError } from '@telperion/js-utils/error/describe-error';
import type { NextFunction, Request, Response } from 'express';
import { catchError, defaultIfEmpty, defer, distinctUntilChanged, firstValueFrom, forkJoin, groupBy, map, mergeMap, type Observable, of, skip, startWith, Subject, tap, throwError, timeout } from 'rxjs';

import type { InjectedDependencies } from '../access/access-guard-options';
import { injectDependencies } from '../internal/inject-dependencies';
import type { HealthCheckOptions, HealthCheckType, HealthReport } from './health-check-options';

/**
 * How one check went: why it failed, or `null` when it passed
 */
interface HealthOutcome {
  name: string;
  reason: string | null;
}

/**
 * #### Create Health Check
 *
 * Creates a middleware that answers `GET /health` from named checks of what the service depends on: its databases,
 * Redis, a storage folder. All of them run at once, on every request, and each has `timeout` to answer:
 *
 * - all pass: **200** `{ "status": "ok", "failing": [] }`
 * - only `optional` ones fail: **200** `{ "status": "degraded", "failing": ["cache"] }`
 * - any other fails: **503** `{ "status": "error", "failing": ["database"] }`
 *
 * The answer is public, so it never says why a check fails. The server's log does, once when a check starts failing and
 * once when it recovers, not on every request.
 *
 * `checks` receives the `inject` providers, like a factory provider's `useFactory`. Pass the class to `handlers` of
 * `bootstrapService`, where it answers before guards, rate limits and the service's own `/health`. Express only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { bootstrapService } from '@telperion/nest-pack/bootstrap';
 * import { createHealthCheck } from '@telperion/nest-pack/health';
 *
 * export const HealthCheck = createHealthCheck({
 *   inject: [DataSource, RedisClient],
 *   checks: (database: DataSource, redis: RedisClient) => ({
 *     database: () => database.query('SELECT 1'),
 *     cache: () => redis.ping(),
 *   }),
 *   optional: ['cache'], // the service works without it, only slower
 * });
 *
 * @Module({ providers: [HealthCheck] })
 * export class AppModule {}
 *
 * await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [HealthCheck] });
 * ```
 * * * *
 * @param options The checks, which of them are optional, and the providers they need
 * @returns An injectable middleware class
 */
export function createHealthCheck<const Name extends string, const Tokens extends readonly InjectionToken[] = []>(options: HealthCheckOptions<Name, Tokens>): HealthCheckType {
  const { inject = [], optional = [], timeout: limit = 3_000, path = '/health' } = options;
  const expendable = new Set<string>(optional);

  @Injectable()
  class HealthCheck implements NestMiddleware {
    private static readonly logger = new Logger('HealthCheck');

    /** How each check went, on every request */
    private readonly outcomes = new Subject<HealthOutcome>();
    /** How every check goes when it is asked now, in the order they were declared */
    private readonly current: Observable<HealthOutcome[]>;

    /**
     * @param dependencies The `inject` providers
     */
    constructor(...dependencies: unknown[]) {
      const checks = Object.entries<() => unknown>(options.checks(...(dependencies as InjectedDependencies<Tokens>)));

      this.current = forkJoin(checks.map(([name, check]) => HealthCheck.outcome(name, check).pipe(tap(outcome => this.outcomes.next(outcome))))).pipe(defaultIfEmpty([]));
      this.outcomes.pipe(groupBy(({ name }) => name), mergeMap(check => HealthCheck.changes(check))).subscribe(outcome => HealthCheck.log(outcome));
    }

    use(request: Request, response: Response, next: NextFunction): void {
      if (request.path !== path) {
        next();

        return;
      }

      firstValueFrom(this.current).then(outcomes => {
        const report = HealthCheck.report(outcomes);
        response.status(report.status === 'error' ? 503 : 200).set('Cache-Control', 'no-store').json(report);
      }, next);
    }

    /** Runs a check: passes, fails, or fails for taking too long */
    private static outcome(name: string, check: () => unknown): Observable<HealthOutcome> {
      return defer(async () => check()).pipe(
        timeout({ first: limit, with: () => throwError(() => new Error(`no answer within ${limit} ms`)) }),
        map(() => ({ name, reason: null })),
        catchError((error: unknown) => of({ name, reason: describeError(error) })),
      );
    }

    /** The outcomes of one check that differ from the one before: it starts out passing */
    private static changes(outcomes: Observable<HealthOutcome>): Observable<HealthOutcome> {
      return outcomes.pipe(
        startWith({ name: '', reason: null }),
        distinctUntilChanged((before, now) => (before.reason === null) === (now.reason === null)),
        skip(1),
      );
    }

    private static log({ name, reason }: HealthOutcome): void {
      if (reason === null) {
        HealthCheck.logger.log(`${name} recovered`);
      } else {
        HealthCheck.logger.error(`${name} failed: ${reason}`);
      }
    }

    private static report(outcomes: readonly HealthOutcome[]): HealthReport {
      const failing = outcomes.filter(({ reason }) => reason !== null).map(({ name }) => name);
      const required = failing.some(name => !expendable.has(name));

      return { status: required ? 'error' : failing.length ? 'degraded' : 'ok', failing };
    }
  }

  injectDependencies(HealthCheck, inject);

  return HealthCheck;
}
