import { HttpClient, HttpParams } from "@angular/common/http";
import { computed, DestroyRef, inject, Injector, Signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { map as objectMap } from '@telperion/js-utils/object/map';
import { isFalsy } from '@telperion/js-utils/is-falsy';
import { defer } from '@telperion/js-utils/function/defer';
import { toObservable } from "@telperion/ng-pack/utils";
import { catchError, combineLatest, debounceTime, filter, firstValueFrom, map, mapTo, merge, Observable, of, scan, startWith, Subject, switchMap } from "rxjs";

import { FetcherKeep, keepRule } from "./fetcher-keep";
import { FetcherStep, reduceFetcher, startOf } from "./fetcher-state";

interface FetcherSignalOptionTypes<
  Result,
  Body,
  Params extends Record<string, string>,
  QueryParams extends Record<string, string> | HttpParams
> {
  url?: string;
  method?: Parameters<HttpClient['request']>[0];
  headers?: Record<string, string>;
  body?: Body;
  queryParams?: QueryParams;
  params?: Params;
  fallback?: Result;
  skip?: boolean;
}

type ParsedFetcherSignalOptions<
  Result,
  Body,
  Params extends Record<string, string>,
  QueryParams extends Record<string, string> | HttpParams
> = {
  [K in keyof FetcherSignalOptionTypes<Result, Body, Params, QueryParams>]: Observable<FetcherSignalOptionTypes<Result, Body, Params, QueryParams>[K]>;
}

type OptionDefaults<
  Result,
  Body,
  Params extends Record<string, string>,
  QueryParams extends Record<string, string> | HttpParams
> = {
  [K in keyof FetcherSignalOptionTypes<Result, Body, Params, QueryParams>]-?: FetcherSignalOptionTypes<Result, Body, Params, QueryParams>[K];
}

/**
 * Options accepted by {@link fetcherSignal}.
 *
 * Every field accepts a plain value, a `Signal`, a `Promise`, or an `Observable`
 * of that value. When a reactive option emits a new value, the request is
 * re-executed (debounced by 10ms).
 *
 * - `url` — endpoint URL. Supports `:name` placeholders filled from `params`.
 * - `method` — HTTP method (default: `'get'`).
 * - `headers` — request headers.
 * - `body` — request body for non-`get` methods.
 * - `queryParams` — query string parameters as a plain object or `HttpParams`.
 * - `params` — values for `:name` URL placeholders (URL-encoded; missing keys throw).
 * - `fallback` — the value while there is no answer to show: before the first one, and when `keep` drops one.
 * - `keep` — whether the last answer stays on screen when a request starts and when it fails: a name or a function, see
 *   {@link FetcherKeep}. By default it stays until the next request has an answer. Not reactive.
 * - `skip` — while `true`, no request is sent (nor reloaded): the value is `fallback`, `loading`
 *   is `false` and `error` is `null`. E.g. `skip: computed(() => ids().length === 0)`.
 * - `reloadOn` — an `Observable` whose every emission re-runs the current request, like
 *   `reload()` but declarative (e.g. a server-sent event stream announcing changes). Its values
 *   are ignored. It is subscribed while the fetcher has a request to run, and subscribed again
 *   when the other options change.
 */
export type FetcherSignalOptions<
  Result,
  Body,
  Params extends Record<string, string>,
  QueryParams extends Record<string, string> | HttpParams
> = {
  [K in keyof FetcherSignalOptionTypes<Result, Body, Params, QueryParams>]:
    FetcherSignalOptionTypes<Result, Body, Params, QueryParams>[K]
    | Signal<FetcherSignalOptionTypes<Result, Body, Params, QueryParams>[K]>
    | Promise<FetcherSignalOptionTypes<Result, Body, Params, QueryParams>[K]>
    | Observable<FetcherSignalOptionTypes<Result, Body, Params, QueryParams>[K]>;
} & {
  keep?: FetcherKeep<Result>;
  reloadOn?: Observable<unknown>;
}

/**
 * A `Signal<Result>` extended with request state and a manual reload trigger.
 *
 * - call the signal to read the latest result (or `fallback` while there is none to show)
 * - `error` — latest error; reset to `null` on each successful response
 * - `loading` — `true` while a request is in flight, `false` once it has an answer or failed
 * - `stale` — the value shown is the answer to an earlier request: the latest one is still in flight, or failed. `false`
 *   while `fallback` shows
 * - `reload()` — re-run the current request without changing options (declaratively: the
 *   `reloadOn` option). Returns a
 *   `Promise<void>` that resolves once the request has an answer or failed.
 * - `loaded` — getter returning a fresh `Promise<void>` that resolves the next time
 *   `loading` flips back to `false`. Useful for `await`ing the next response in tests,
 *   route resolvers, or effects without subscribing to signals.
 */
export type FetcherSignal<Result> = Signal<Result> & {
  error: Signal<Error | null>;
  loading: Signal<boolean>;
  stale: Signal<boolean>;
  reload(): Promise<void>;
  readonly loaded: Promise<void>;
}

/**
 * Creates a reactive HTTP fetcher exposed as a `Signal`.
 *
 * Built on Angular's `HttpClient`. Any reactive option ({@link FetcherSignalOptions})
 * automatically re-triggers the request when it changes. Exposes `loading` and `error`
 * signals plus a `reload()` method.
 *
 * @param options Request configuration. See {@link FetcherSignalOptions}.
 * @param injector Optional `Injector` for use outside an injection context.
 * @returns A {@link FetcherSignal} for the response.
 *
 * @example
 * ```ts
 * const users = fetcherSignal<User[]>({
 *   url: '/api/users',
 *   queryParams: computed(() => ({ q: search() })),
 *   fallback: []
 * });
 *
 * users();          // current value (or fallback)
 * users.loading();  // boolean
 * users.error();    // Error | null
 * await users.loaded;     // wait for the next response
 * await users.reload();   // re-run request and wait for the next response
 * ```
 */
export function fetcherSignal<
  Result = any,
  Body = null,
  Params extends Record<string, string> = {},
  QueryParams extends Record<string, string> | HttpParams = {}
>(
  options: FetcherSignalOptions<Result, Body, Params, QueryParams>,
  injector?: Injector
): FetcherSignal<Result> {
  // Kept for the whole lifetime: signal options, toSignal and the `loaded` getter (called later,
  // e.g. from a click handler through reload()) all need it outside the injection context.
  const contextInjector = injector ?? inject(Injector);
  const client = contextInjector.get(HttpClient);
  const destroyRef = contextInjector.get(DestroyRef);
  const defaultOptions: OptionDefaults<Result, Body, Params, QueryParams> = {
    url: '',
    method: 'get',
    headers: {},
    body: null!,
    queryParams: {} as QueryParams,
    params: {} as Params,
    fallback: null!,
    skip: false
  };

  const { reloadOn, keep, ...requestOptions } = options;
  const {
    url,
    method,
    headers,
    body,
    queryParams,
    params,
    fallback,
    skip
  } = parseOptions(requestOptions, contextInjector);

  const optionsArray = [
    url ?? of(defaultOptions.url),
    method ?? of(defaultOptions.method),
    headers ?? of(defaultOptions.headers),
    body ?? of(defaultOptions.body),
    queryParams ?? of(defaultOptions.queryParams),
    params ?? of(defaultOptions.params),
    skip ?? of(defaultOptions.skip)
  ] as const;

  const keeps = keepRule(keep, contextInjector);
  const reloadTrigger = new Subject<void>();
  const reloads = reloadOn ? merge(reloadTrigger, reloadOn) : reloadTrigger;

  const state$ = combineLatest(optionsArray).pipe(
    map(([url, method, headers, body, queryParams, params, skip]) => ({
      url: url ?? defaultOptions.url,
      method: method ?? defaultOptions.method,
      headers: headers ?? defaultOptions.headers,
      body: body ?? defaultOptions.body,
      queryParams: queryParams ?? defaultOptions.queryParams,
      params: params ?? defaultOptions.params,
      skip: skip ?? defaultOptions.skip
    })),
    debounceTime(10),
    // A skipped fetcher sends nothing and ignores reloads until it is no longer skipped
    switchMap(options => options.skip ? of(options) : reloads.pipe(mapTo(options), startWith(options))),
    switchMap(({ skip, ...request }): Observable<FetcherStep<Result>> => {
      if (skip) return of({ type: 'skipped' });

      const { url, method, headers, body, queryParams, params } = request;

      return client.request<Result>(method, parseUrlWithParams(url, params), { headers, body, observe: 'body', params: queryParams }).pipe(
        map(value => ({ type: 'answered' as const, request, value })),
        catchError((error: Error) => of({ type: 'failed' as const, request, error })),
        startWith({ type: 'started' as const, request })
      );
    }),
    scan(reduceFetcher(keeps), startOf<Result>())
  );

  const state = toSignal(state$, { initialValue: startOf<Result>(), injector: contextInjector });
  const fallbackSignal = toSignal(fallback as Observable<Result> ?? of(defaultOptions.fallback), { initialValue: defaultOptions.fallback, injector: contextInjector });
  const loading = computed(() => state().loading);
  // A new promise on each read; it resolves without a value when the fetcher is destroyed first, also before the read:
  // a destroyed injector gives no observable of a signal any more
  const loaded = () => firstValueFrom(of(destroyRef).pipe(
    filter(({ destroyed }) => !destroyed),
    switchMap(() => toObservable(loading, contextInjector)),
    filter(isFalsy),
    mapTo(void 0)
  ), { defaultValue: void 0 });

  // `loaded` is defined as a getter: Object.assign would read it once and keep that first promise
  return Object.defineProperty(Object.assign(computed(() => {
    const { answer } = state();

    return answer ? answer.value : fallbackSignal();
  }), {
    error: computed(() => state().error),
    loading,
    stale: computed(() => state().stale),
    reload() {
      reloadTrigger.next();

      return defer().then(loaded);
    }
  }), 'loaded', { get: loaded, enumerable: true }) as FetcherSignal<Result>;
}

function parseUrlWithParams(url: string, params: Record<string, string>): string {
  return url.replace(/:([a-zA-Z0-9_]+)/g, (_, key) => {
    if (key in params) {
      return encodeURIComponent(params[key]);
    }
    throw new Error(`Missing parameter '${key}' for URL '${url}'`);
  });
}

function parseOptions<
  Result,
  Body,
  Params extends Record<string, string>,
  QueryParams extends Record<string, string> | HttpParams
>(
  options: Omit<FetcherSignalOptions<Result, Body, Params, QueryParams>, 'reloadOn'>,
  injector: Injector
) {
  return objectMap(options, value => toObservable(value, injector)) as ParsedFetcherSignalOptions<Result, Body, Params, QueryParams>;
}
