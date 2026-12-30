import { HttpParams } from '@angular/common/http';
import { inject, InjectionToken, type Provider } from '@angular/core';
import { jsonEqual } from '@telperion/js-utils/object/json-equal';

/** The parts of a request whose change makes it another request */
export type FetcherRequestPart = 'url' | 'method' | 'headers' | 'body' | 'queryParams' | 'params';

/** What a {@link FetcherKeep} function sees when a request starts, and when it fails */
export interface FetcherKeepStep<Result = unknown> {
  /** The value that is shown: the answer to an earlier request */
  readonly value: Result;
  /**
   * What differs between this request and the one the value answered, in content: `['params']` for another item,
   * empty for a reload
   */
  readonly changed: readonly FetcherRequestPart[];
  /** Why this request failed; `null` while it starts */
  readonly error: Error | null;
}

/** Whether a value stays, for one step of a fetcher */
export type FetcherKeepCheck<Result = unknown> = (step: FetcherKeepStep<Result>) => boolean;

/**
 * A rule of {@link FetcherKeep} as a function. `inherited` is the rule it stands in for: the one of the nearest
 * {@link provideFetcherSignal} above, else the default. Ask it to change that rule, leave it out to replace it.
 */
export type FetcherKeepRule<Result = unknown> = (step: FetcherKeepStep<Result>, inherited: FetcherKeepCheck) => boolean;

/** A ready-made rule of {@link fetcherKeep} */
export type FetcherKeepName = 'until-answered' | 'same-request' | 'until-error';

/**
 * Whether a `fetcherSignal` goes on showing the value it has when a request starts, and when it fails. A name, or a
 * function that answers `false` to go back to `fallback`:
 *
 * - `'until-answered'` (the default): until the next request has an answer. It stays while another page or search
 *   loads and when a reload fails, and goes when a changed request fails. For lists and searches
 * - `'same-request'`: only for the same request. It stays when a reload fails, and goes as soon as the request changes.
 *   For the page of one item, where the last item must not show under the next one's address
 * - `'until-error'`: until any request fails, also a reload
 *
 * A name, and a function that does not ask `inherited`, replace the app's rule. To add to it, build on `inherited()`:
 * `everyOf(inherited(), 'same-request')`.
 */
export type FetcherKeep<Result = unknown> = FetcherKeepName | FetcherKeepRule<Result>;

/**
 * The ready-made rules of {@link FetcherKeep} by name, as plain functions of a step. To build a rule, `untilAnswered()`,
 * `sameRequest()`, `inherited()` and `everyOf()` are shorter.
 */
export const fetcherKeep: Readonly<Record<FetcherKeepName, FetcherKeepCheck>> = {
  'until-answered': ({ changed, error }) => error === null || changed.length === 0,
  'same-request': ({ changed }) => changed.length === 0,
  'until-error': ({ error }) => error === null,
};

/** Defaults of every `fetcherSignal` in an injector: see {@link provideFetcherSignal} */
export interface FetcherSignalDefaults {
  /** The rule of a `fetcherSignal` without a `keep` of its own, and what `inherited` is for one with it */
  keep?: FetcherKeep;
}

/** The rule in force in an injector */
const INHERITED_KEEP = new InjectionToken<FetcherKeepCheck>('INHERITED_KEEP', { factory: () => fetcherKeep['until-answered'] });

/**
 * Sets the defaults of every `fetcherSignal` in this injector and below. In a route it can build on the app's.
 *
 * ```ts
 * // Nothing stays on the screen of someone who may not see it any more. What a status means is up to the app
 * providers: [provideFetcherSignal({ keep: untilAnswered({ except: [401, 403, 404] }) })]
 * ```
 */
export function provideFetcherSignal({ keep }: FetcherSignalDefaults): Provider {
  return {
    provide: INHERITED_KEEP,
    useFactory: () => keepOver(keep, inject(INHERITED_KEEP, { skipSelf: true, optional: true }) ?? fetcherKeep['until-answered']),
  };
}

/** The rule of one fetcher, ready to ask: its own over the inherited one. Internal. */
export function keepRule<Result>(keep: FetcherKeep<Result> | undefined, injector: { get<T>(token: InjectionToken<T>, notFound: T): T }): FetcherKeepCheck<Result> {
  return keepOver(keep, injector.get(INHERITED_KEEP, fetcherKeep['until-answered']));
}

/** A rule as a function, also when it is given by name. Internal. */
export function asKeepRule<Result>(keep: FetcherKeep<Result>): FetcherKeepRule<Result> {
  return typeof keep === 'function' ? keep : fetcherKeep[keep];
}

function keepOver<Result>(keep: FetcherKeep<Result> = (step, inherited) => inherited(step), inherited: FetcherKeepCheck): FetcherKeepCheck<Result> {
  const rule = asKeepRule(keep);

  return step => rule(step, inherited);
}

/** A request as its options say it */
export type FetcherRequest = Readonly<Record<FetcherRequestPart, unknown>>;

const PARTS: readonly FetcherRequestPart[] = ['url', 'method', 'headers', 'body', 'queryParams', 'params'];

/** The parts in which two requests differ. Internal. */
export function changedParts(before: FetcherRequest, after: FetcherRequest): readonly FetcherRequestPart[] {
  return PARTS.filter(part => !sameContent(before[part], after[part]));
}

/** By content for JSON values and `HttpParams`; anything else, such as a `FormData`, only equals itself */
function sameContent(before: unknown, after: unknown): boolean {
  const [a, b] = [before, after].map(value => (value instanceof HttpParams ? value.toString() : value));

  return a === b || (isJson(a) && isJson(b) && jsonEqual(a, b));
}

function isJson(value: unknown): boolean {
  return Array.isArray(value) || (typeof value === 'object' && value !== null && [Object.prototype, null].includes(Object.getPrototypeOf(value)));
}
