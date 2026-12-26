/** A value and how long it may be used, in milliseconds */
export interface Expiring<T> {
  value: T;
  ttl: number;
}

/**
 * A cache of loaded values that each tell how long they last. Callers that ask while a value loads share that one
 * load; a load that fails is not kept.
 *
 * Internal to this package: not exported.
 */
export class ExpiringCache<T> {
  readonly #entries = new Map<string, { until: number; value: Promise<T> }>();

  /**
   * @param now The clock
   */
  constructor(private readonly now: () => number = () => Date.now()) {}

  /**
   * @param key The value's key
   * @param load Loads the value when there is none, or it has expired
   * @returns The value
   */
  get(key: string, load: () => Promise<Expiring<T>>): Promise<T> {
    const entry = this.#entries.get(key);

    return entry && entry.until > this.now() ? entry.value : this.#load(key, load);
  }

  /**
   * Forgets a value before it expires
   *
   * @param key The value's key
   */
  delete(key: string): void {
    this.#entries.delete(key);
  }

  #load(key: string, load: () => Promise<Expiring<T>>): Promise<T> {
    const loading = load();
    const entry = { until: Infinity, value: loading.then(({ value }) => value) };

    this.#entries.set(key, entry);
    loading.then(
      ({ ttl }) => void (entry.until = this.now() + ttl),
      () => this.#entries.get(key) === entry && this.#entries.delete(key),
    );

    return entry.value;
  }
}
