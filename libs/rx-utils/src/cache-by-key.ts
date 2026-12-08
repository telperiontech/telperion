import { defer, type Observable, type ObservableInput, shareReplay, tap } from 'rxjs';

/**
 * Options of {@link cacheByKey}
 */
export interface CacheByKeyOptions<I, K> {
  /**
   * The cache key of an input; inputs with the same key share one entry, e.g. a config hashed into a string
   *
   * @default the input itself
   */
  key?: (input: I) => K;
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
 * (`shareReplay(1)`), and dropped when it fails, so the next caller retries instead of getting the cached error.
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
 * @param create Creates the value of an input: a value-returning Promise, Observable or other `ObservableInput`;
 * only its last value before completion matters to late subscribers
 * @param options How inputs map to cache keys
 * @returns The cache: `get(input)`, `delete(input)` and `keys()`
 */
export function cacheByKey<I, T, K = I>(create: (input: I) => ObservableInput<T>, options: CacheByKeyOptions<I, K> = {}): CacheByKey<I, T, K> {
  return new ObservableCache(create, options.key ?? (input => input as unknown as K));
}

/**
 * The entries behind {@link cacheByKey}
 */
class ObservableCache<I, T, K> implements CacheByKey<I, T, K> {
  readonly #entries = new Map<K, Observable<T>>();

  constructor(
    private readonly create: (input: I) => ObservableInput<T>,
    private readonly key: (input: I) => K,
  ) {}

  get(input: I): Observable<T> {
    const key = this.key(input);

    return this.#entries.get(key) ?? this.#add(key, input);
  }

  delete(input: I): void {
    this.#entries.delete(this.key(input));
  }

  keys(): IterableIterator<K> {
    return this.#entries.keys();
  }

  /**
   * A new shared entry for the key, which drops itself when creating its value fails
   */
  #add(key: K, input: I): Observable<T> {
    const entry: Observable<T> = defer(() => this.create(input)).pipe(
      tap({ error: () => this.#drop(key, entry) }),
      shareReplay(1),
    );

    this.#entries.set(key, entry);

    return entry;
  }

  /**
   * Drops the entry of the key unless it was replaced meanwhile
   */
  #drop(key: K, entry: Observable<T>): void {
    [this.#entries.get(key)].filter(current => current === entry).forEach(() => this.#entries.delete(key));
  }
}
