import { HttpErrorResponse } from '@angular/common/http';

import { asKeepRule, type FetcherKeep, fetcherKeep, type FetcherKeepRule } from './fetcher-keep';

/** Options of {@link untilAnswered}, {@link sameRequest} and {@link inherited} */
export interface FetcherKeepOptions {
  /**
   * The failures after which nothing stays, whatever the rule says: HTTP statuses, or a function of the error
   *
   * @default none
   */
  readonly except?: readonly number[] | ((error: Error) => boolean);
}

/**
 * `keep: 'until-answered'` with exceptions: the last answer stays until the next request has one, so also when a reload
 * fails, unless it fails with one of `except`.
 *
 * ```ts
 * provideFetcherSignal({ keep: untilAnswered({ except: [401, 403, 404] }) })
 * ```
 */
export function untilAnswered(options?: FetcherKeepOptions): FetcherKeepRule {
  return withExceptions(fetcherKeep['until-answered'], options);
}

/**
 * `keep: 'same-request'` with exceptions: the last answer stays only for the same request, unless that fails with one
 * of `except`.
 *
 * It replaces the app's rule with its exceptions. A page that only wants to be stricter uses
 * `everyOf(inherited(), sameRequest())`.
 */
export function sameRequest(options?: FetcherKeepOptions): FetcherKeepRule {
  return withExceptions(fetcherKeep['same-request'], options);
}

/** `keep: 'until-error'` as a function. Nothing stays after an error, so there are no exceptions to it. */
export function untilError(): FetcherKeepRule {
  return fetcherKeep['until-error'];
}

/**
 * The rule this one stands in for: the one of the nearest `provideFetcherSignal` above, else the default. With `except`,
 * nothing stays after these failures either.
 *
 * ```ts
 * keep: inherited({ except: [410] })               // the app's rule, and a 410 empties this page too
 * keep: everyOf(inherited(), 'same-request')       // the app's rule, and another item empties it as well
 * ```
 */
export function inherited(options?: FetcherKeepOptions): FetcherKeepRule {
  return withExceptions((step, rule) => rule(step), options);
}

/**
 * A value stays only while every one of these rules keeps it. Takes names and functions.
 *
 * ```ts
 * // The page of one item, with the exceptions of the app
 * readonly item = fetcherSignal<Item | null>({ url: '/api/items/:id', params, fallback: null, keep: everyOf(inherited(), 'same-request') });
 * ```
 */
export function everyOf<Result = unknown>(...keeps: readonly FetcherKeep<Result>[]): FetcherKeepRule<Result> {
  const rules = keeps.map(asKeepRule);

  return (step, above) => rules.every(rule => rule(step, above));
}

function withExceptions(rule: FetcherKeepRule, { except = [] }: FetcherKeepOptions = {}): FetcherKeepRule {
  const isExcepted = typeof except === 'function' ? except : (error: Error) => error instanceof HttpErrorResponse && except.includes(error.status);

  return (step, above) => rule(step, above) && !(step.error !== null && isExcepted(step.error));
}
