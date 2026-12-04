/** Options of a {@link ShardedMap}. Every version derived with `set` and `delete` keeps them. */
export interface ShardedMapOptions<K> {
  /**
   * Number of shards, a positive integer (default {@link ShardedMap.DEFAULT_SHARDS}). More shards make
   * `set` and `delete` copy fewer entries but a longer shard index; around `√size` balances both.
   */
  shards?: number;
  /**
   * Hashes a key to an integer that picks its shard. Equal keys (by `SameValueZero`, as in `Map`) must
   * hash equally. The default hashes `String(key)` with FNV-1a, which spreads strings, numbers and
   * other primitives; give object keys a hash of their identity, e.g.
   * `(user) => ShardedMap.fnv1a(user.id)`, or they all land in one shard (still correct, but `set`
   * then copies every entry).
   */
  hash?: (key: K) => number;
}

/**
 * #### Sharded Map
 *
 * An immutable map for reducers that change one entry per event. `set` and `delete` return a new
 * map that copies only the shard holding the key (about `size / shards` entries) and the shard index,
 * instead of every entry as `new Map(map).set(key, value)` does; the unchanged shards are shared
 * between versions. Reads go to a plain `Map`.
 *
 * It implements `ReadonlyMap`, so code that only reads takes it where it takes a `Map`, and
 * `new Map(sharded)` copies it back.
 *
 * | Operation | Cost |
 * | --- | --- |
 * | `get`, `has` | one hash of the key, one `Map` lookup |
 * | `set`, `delete` | copies one shard (`size / shards` entries) and the shard index (`shards` slots) |
 * | `size` | constant |
 * | iteration, `forEach` | `size + shards`, entries grouped by shard (not in insertion order) |
 *
 * `set` with the value already stored (by `Object.is`) and `delete` of a missing key return the same
 * instance, so reference equality tells whether anything changed.
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { ShardedMap } from "@telperion/js-utils/map";
 *
 * const empty = ShardedMap.empty<string, number>();
 * const one = empty.set("a", 1);
 * const two = one.set("b", 2);
 *
 * one.has("b"); // false: earlier versions never change
 * two.delete("missing") === two; // true
 * new Map(two); // Map { "a" => 1, "b" => 2 }
 * ```
 * * * *
 */
export class ShardedMap<K, V> implements ReadonlyMap<K, V> {
  /** Shard count used when the options name none. */
  static readonly DEFAULT_SHARDS = 64;

  static readonly #NO_ENTRIES: ReadonlyMap<never, never> = new Map<never, never>();

  readonly size: number;
  readonly #shards: readonly ReadonlyMap<K, V>[];
  readonly #hash: (key: K) => number;

  private constructor(shards: readonly ReadonlyMap<K, V>[], hash: (key: K) => number, size: number) {
    this.#shards = shards;
    this.#hash = hash;
    this.size = size;
  }

  /** An empty map with the given options. */
  static empty<K, V>({ shards = ShardedMap.DEFAULT_SHARDS, hash = ShardedMap.#defaultHash }: ShardedMapOptions<K> = {}): ShardedMap<K, V> {
    return new ShardedMap<K, V>(Array.from({ length: shards }, () => ShardedMap.#NO_ENTRIES), hash, 0);
  }

  /** A map of the given entries (later entries win, as in `new Map(entries)`). */
  static from<K, V>(entries: Iterable<readonly [K, V]>, options?: ShardedMapOptions<K>): ShardedMap<K, V> {
    return Array.from(entries).reduce((map, [key, value]) => map.set(key, value), ShardedMap.empty<K, V>(options));
  }

  /**
   * 32-bit FNV-1a hash of a string, one step per code point, as an unsigned integer. For text without
   * astral characters (emoji, rare CJK) it equals FNV-1a over the UTF-16 code units.
   */
  static fnv1a(value: string): number {
    return Array.from(value).reduce((hash, char) => Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193), 0x811c9dc5) >>> 0;
  }

  get(key: K): V | undefined {
    return this.#shards[this.#index(key)].get(key);
  }

  has(key: K): boolean {
    return this.#shards[this.#index(key)].has(key);
  }

  /** A map with `key` set to `value`; this one is unchanged. Returns this map when it already holds that value. */
  set(key: K, value: V): ShardedMap<K, V> {
    const index = this.#index(key);
    const shard = this.#shards[index];
    const present = shard.has(key);

    return present && Object.is(shard.get(key), value)
      ? this
      : this.#with(index, new Map(shard).set(key, value), present ? this.size : this.size + 1);
  }

  /** A map without `key`; this one is unchanged. Returns this map when it has no such key. */
  delete(key: K): ShardedMap<K, V> {
    const index = this.#index(key);
    const shard = this.#shards[index];

    return shard.has(key) ? this.#with(index, ShardedMap.#without(shard, key), this.size - 1) : this;
  }

  forEach(callbackfn: (value: V, key: K, map: ReadonlyMap<K, V>) => void, thisArg?: unknown): void {
    this.#shards.forEach((shard) => shard.forEach((value, key) => callbackfn.call(thisArg, value, key, this)));
  }

  *entries(): MapIterator<[K, V]> {
    for (const shard of this.#shards) yield* shard.entries();
  }

  *keys(): MapIterator<K> {
    for (const shard of this.#shards) yield* shard.keys();
  }

  *values(): MapIterator<V> {
    for (const shard of this.#shards) yield* shard.values();
  }

  [Symbol.iterator](): MapIterator<[K, V]> {
    return this.entries();
  }

  get [Symbol.toStringTag](): string {
    return 'ShardedMap';
  }

  #index(key: K): number {
    return (this.#hash(key) >>> 0) % this.#shards.length;
  }

  #with(index: number, shard: ReadonlyMap<K, V>, size: number): ShardedMap<K, V> {
    return new ShardedMap(
      this.#shards.map((current, i) => (i === index ? shard : current)),
      this.#hash,
      size,
    );
  }

  static #without<K, V>(shard: ReadonlyMap<K, V>, key: K): ReadonlyMap<K, V> {
    return new Map(Array.from(shard).filter(([current]) => !Object.is(current, key) && !(current === key)));
  }

  static #defaultHash(key: unknown): number {
    return ShardedMap.fnv1a(String(key));
  }
}
