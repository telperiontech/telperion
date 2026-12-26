import { defer, NEVER, type Observable, type ObservableInput, shareReplay, Subject, type Subscription, switchMap, tap } from 'rxjs';

/**
 * Options of {@link cacheByKey}
 */
export interface CacheByKeyOptions<I, K, T = unknown> {
  /**
   * The cache key of an input; inputs with the same key share one entry, e.g. a config hashed into a string
   *
   * @default the input itself
   */
  key?: (input: I) => K;

  /**
   * When to drop an entry, told by its value: the entry is dropped at the first value of the Observable or Promise it
   * returns, so the next `get()` creates it again, e.g. `() => timer(3_600_000)` or a stream that says the value changed
   *
   * It is subscribed when the value arrives, once per entry, and again for each newer value of a `create` with several.
   * Completing without a value keeps the entry; an error drops it. It is unsubscribed when the entry is dropped.
   *
   * @default never
   */
  dropOn?: (value: T) => ObservableInput<unknown>;
}

/**
 * The cache of {@link cacheByKey}
 */
export interface CacheByKey<I, T, K = I> {
  /**
   * The entry of an input: created on first use, then shared by everyone who asks for its key
   *
   * The value is created when the entry is first subscribed and replayed to every later subscriber. When creating it
   * fails, every current subscriber gets the error and the entry is dropped, so the next `get()` creates it again.
   */
  get(input: I): Observable<T>;

  /**
   * Drops the entry of an input, so the next `get()` creates it again; current subscribers keep their value
   */
  delete(input: I): void;

  /**
   * The keys of the current entries
   */
  keys(): IterableIterator<K>;
}

/**
 * A lazily filled cache of Observables by key: each entry is created once with `create`, shared and replayed
 * (`shareReplay(1)`), and dropped when it fails, so the next caller retries instead of getting the cached error, or when
 * a stream or timer given as `dropOn` says its value is done.
 * Useful for expensive lookups per key, such as the discovery of an OIDC client per identity provider or a
 * connection per database URL.
 *
 * ```ts
 * import { cacheByKey } from '@telperion/rx-utils/cache-by-key';
 *
 * const clients = cacheByKey((config: IdpConfig) => discover(config), {
 *   key: config => [config.issuer, config.clientId].join('|'),
 * });
 *
 * clients.get(config).subscribe(client => client.authorizationUrl());
 * ```
 *
 * Entries stay until they fail or are deleted, unless `dropOn` says when a value is done:
 *
 * ```ts
 * const prices = cacheByKey((id: string) => loadPrice(id), { dropOn: () => timer(3_600_000) });
 * const sessions = cacheByKey(openSession, { dropOn: ({ expiresAt }) => timer(new Date(expiresAt)) });
 * ```
 *
 * A pending `timer` keeps a Node.js process alive, holds at most about 24.8 days, and may run late after the computer
 * slept: a value that must not be used past its time needs a check of its own.
 *
 * @param create Creates the value of an input: a value-returning Promise, Observable or other `ObservableInput`;
 * only its last value before completion matters to late subscribers
 * @param options How inputs map to cache keys, and when to drop an entry
 * @returns The cache: `get(input)`, `delete(input)` and `keys()`
 */
export function cacheByKey<I, T, K = I>(create: (input: I) => ObservableInput<T>, options: CacheByKeyOptions<I, K, T> = {}): CacheByKey<I, T, K> {
  return new ObservableCache(create, options.key ?? (input => input as unknown as K), options.dropOn ?? (() => NEVER));
}

/**
 * The entries behind {@link cacheByKey}
 */
class ObservableCache<I, T, K> implements CacheByKey<I, T, K> {
  readonly #entries = new Map<K, readonly [entry: Observable<T>, expiry: Subscription]>();

  constructor(
    private readonly create: (input: I) => ObservableInput<T>,
    private readonly key: (input: I) => K,
    private readonly dropOn: (value: T) => ObservableInput<unknown>,
  ) {}

  get(input: I): Observable<T> {
    const key = this.key(input);

    return this.#entries.get(key)?.[0] ?? this.#add(key, input);
  }

  delete(input: I): void {
    this.#remove(this.key(input));
  }

  keys(): IterableIterator<K> {
    return this.#entries.keys();
  }

  /**
   * A new shared entry for the key, which drops itself when creating its value fails or `dropOn` says so
   */
  #add(key: K, input: I): Observable<T> {
    const values = new Subject<T>();
    const drop = () => this.#drop(key, entry);
    const entry: Observable<T> = defer(() => this.create(input)).pipe(
      tap({ next: value => values.next(value), error: drop }),
      shareReplay(1),
    );

    this.#entries.set(key, [entry, values.pipe(switchMap(value => this.dropOn(value))).subscribe({ next: drop, error: drop })]);

    return entry;
  }

  /**
   * Drops the entry of the key unless it was replaced meanwhile
   */
  #drop(key: K, entry: Observable<T>): void {
    [this.#entries.get(key)?.[0]].filter(current => current === entry).forEach(() => this.#remove(key));
  }

  /**
   * Drops the entry of the key and stops waiting for its `dropOn`
   */
  #remove(key: K): void {
    this.#entries.get(key)?.[1].unsubscribe();
    this.#entries.delete(key);
  }
}
