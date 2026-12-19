/**
 * #### Keyed Map
 *
 * An immutable map whose keys compare by a key of their own, `toKey(key)`, instead of by identity: points,
 * dates, tuples or records as keys, where two equal values are the same key though they are different
 * objects. `set` and `delete` return a new map; the map they were called on never changes.
 *
 * It implements `ReadonlyMap`, so code that only reads takes it where it takes a `Map`. Iteration yields the
 * keys as they were set, in insertion order, and `new Map(keyed)` copies it to a plain `Map`.
 *
 * | Operation | Cost |
 * | --- | --- |
 * | `get`, `has` | one `toKey`, one `Map` lookup |
 * | `set`, `delete` | copies every entry (use `ShardedMap` for large maps that change one entry at a time) |
 * | `size` | constant |
 *
 * `set` with the value already stored (by `Object.is`) and `delete` of a missing key return the same
 * instance, so reference equality tells whether anything changed.
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { KeyedMap } from "@telperion/js-utils/map";
 *
 * const days = KeyedMap.empty<Date, string>(date => date.toISOString().slice(0, 10));
 * const planned = days.set(new Date("2026-12-24"), "Dinner");
 *
 * planned.get(new Date("2026-12-24T18:00Z")); // "Dinner": the same day, another Date
 * days.size; // 0: earlier versions never change
 * ```
 * * * *
 */
export class KeyedMap<K, V> implements ReadonlyMap<K, V> {
  readonly #entries: ReadonlyMap<unknown, readonly [K, V]>;
  readonly #toKey: (key: K) => unknown;

  private constructor(entries: ReadonlyMap<unknown, readonly [K, V]>, toKey: (key: K) => unknown) {
    this.#entries = entries;
    this.#toKey = toKey;
  }

  /**
   * An empty map whose keys compare by `toKey`.
   * @param toKey Turns a key into the value it compares by: a primitive (a string, a number), compared by
   * `SameValueZero` as in a `Map`. Equal keys must give equal values.
   */
  static empty<K, V>(toKey: (key: K) => unknown): KeyedMap<K, V> {
    return new KeyedMap<K, V>(new Map(), toKey);
  }

  /** A map of the given entries whose keys compare by `toKey` (later entries win, as in `new Map(entries)`). */
  static from<K, V>(entries: Iterable<readonly [K, V]>, toKey: (key: K) => unknown): KeyedMap<K, V> {
    return new KeyedMap<K, V>(new Map(Array.from(entries, ([key, value]) => [toKey(key), [key, value]] as const)), toKey);
  }

  get size(): number {
    return this.#entries.size;
  }

  get(key: K): V | undefined {
    return this.#entries.get(this.#toKey(key))?.[1];
  }

  has(key: K): boolean {
    return this.#entries.has(this.#toKey(key));
  }

  /**
   * A map with `key` set to `value`; this one is unchanged. Returns this map when it already holds that
   * value. An entry set again keeps its place in the order and takes the new key.
   */
  set(key: K, value: V): KeyedMap<K, V> {
    const id = this.#toKey(key);
    const stored = this.#entries.get(id);

    return stored && Object.is(stored[1], value)
      ? this
      : new KeyedMap(new Map(this.#entries).set(id, [key, value]), this.#toKey);
  }

  /** A map without `key`; this one is unchanged. Returns this map when it has no such key. */
  delete(key: K): KeyedMap<K, V> {
    const id = this.#toKey(key);

    return this.#entries.has(id)
      ? new KeyedMap(new Map(Array.from(this.#entries).filter(([current]) => !KeyedMap.#same(current, id))), this.#toKey)
      : this;
  }

  forEach(callbackfn: (value: V, key: K, map: ReadonlyMap<K, V>) => void, thisArg?: unknown): void {
    this.#entries.forEach(([key, value]) => callbackfn.call(thisArg, value, key, this));
  }

  *entries(): MapIterator<[K, V]> {
    for (const [key, value] of this.#entries.values()) yield [key, value];
  }

  *keys(): MapIterator<K> {
    for (const [key] of this.#entries.values()) yield key;
  }

  *values(): MapIterator<V> {
    for (const [, value] of this.#entries.values()) yield value;
  }

  [Symbol.iterator](): MapIterator<[K, V]> {
    return this.entries();
  }

  get [Symbol.toStringTag](): string {
    return 'KeyedMap';
  }

  /** `SameValueZero`, the equality of `Map` keys */
  static #same(a: unknown, b: unknown): boolean {
    return a === b || (Number.isNaN(a) && Number.isNaN(b));
  }
}
