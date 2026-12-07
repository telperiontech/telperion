/**
 * #### Lattice
 *
 * A lattice over the values of `T`: `meet` gives the narrower of two values, `join` the wider one. Use it wherever
 * values are layered and each layer may only narrow (or only widen) what the one above allows: limits a plan
 * sets for an organization and the organization for a team, visibility levels, feature flags, allow and deny lists,
 * or merging replicas (a CRDT merge is a `join`).
 *
 * - `meet` and `join` are associative, commutative and idempotent, so the order of the values does not matter
 * - `a` is within `b` (`a ≤ b`) when `meet(a, b)` equals `a`
 * - {@link Lattice.dual} swaps `meet` and `join`: the same values, ordered the other way round
 * - {@link Lattice.record} combines lattices key by key, so records (and records of records) are lattices too
 *
 * * * *
 * Example:
 * ```typescript
 * import { Lattice } from "@telperion/js-utils/lattice";
 *
 * const limits = Lattice.record({
 *   members: Lattice.min,
 *   guests: Lattice.and,
 *   sharing: Lattice.order(['public', 'organization', 'private']),
 *   fileTypes: Lattice.intersection<string>(),
 * });
 *
 * limits.meet({ members: 50, sharing: 'public' }, { members: 10, guests: false });
 * // { members: 10, sharing: 'public', guests: false }
 *
 * limits.within({ members: 20 }, { members: 10 }); // false: 20 is wider than 10
 * ```
 * * * *
 */
export class Lattice<T> {
  /** For messages, e.g. `number (narrower: smaller)` */
  readonly description: string;

  /** The narrower of two values (greatest lower bound) */
  readonly meet: (a: T, b: T) => T;

  /** The wider of two values (least upper bound) */
  readonly join: (a: T, b: T) => T;

  /** Whether a value of unknown origin (e.g. stored JSON) is a value of this lattice */
  readonly accepts: (value: unknown) => value is T;

  /** Whether two values are the same; `Object.is` unless the definition gives one */
  readonly equals: (a: T, b: T) => boolean;

  constructor(definition: Lattice.Definition<T>) {
    this.description = definition.description;
    this.meet = definition.meet;
    this.join = definition.join;
    this.accepts = definition.accepts;
    this.equals = definition.equals ?? Object.is;
  }

  /**
   * Whether `value` is within `ceiling` (`value ≤ ceiling`): it is the narrower of the two, or equal
   */
  within(ceiling: T, value: T): boolean {
    return this.equals(this.meet(ceiling, value), value);
  }

  /**
   * The narrowest of the values, or `undefined` when there are none (nothing narrows anything)
   */
  meetAll(values: readonly T[]): T | undefined {
    return this.meetSourced(values.map(value => ({ value, source: undefined })))?.value;
  }

  /**
   * The wider of all the values, or `undefined` when there are none
   */
  joinAll(values: readonly T[]): T | undefined {
    return this.dual().meetAll(values);
  }

  /**
   * The narrowest of the values, with the source of the last value that narrowed it, e.g. which layer of a
   * settings chain limits a value. Equal values keep the earlier source, so a source is named only when it
   * narrows. `undefined` when there are no values.
   */
  meetSourced<S>(entries: readonly Lattice.Sourced<T, S>[]): Lattice.Sourced<T, S> | undefined {
    return entries.slice(0, 1).map(first => entries.slice(1).reduce((current, next) => this.#narrower(current, next), first))[0];
  }

  /**
   * The same values ordered the other way round: `meet` and `join` swapped, e.g. `Lattice.max` is `Lattice.min.dual()`
   *
   * @param description The dual's description; this lattice's by default
   */
  dual(description = this.description): Lattice<T> {
    return new Lattice({ description, meet: this.join, join: this.meet, accepts: this.accepts, equals: this.equals });
  }

  /**
   * The same lattice over fewer values, e.g. whole numbers of at least 2:
   * `Lattice.min.refine('whole number ≥ 2', value => Number.isInteger(value) && value >= 2)`
   *
   * The values `accepts` keeps must be closed under `meet` and `join` (the narrower or wider of two kept values is
   * kept too), which holds for ranges and whole numbers.
   */
  refine(description: string, accepts: (value: T) => boolean): Lattice<T> {
    return new Lattice({
      description,
      meet: this.meet,
      join: this.join,
      accepts: (value: unknown): value is T => this.accepts(value) && accepts(value),
      equals: this.equals,
    });
  }

  /** The new value when it narrows the current one, the current one otherwise */
  #narrower<S>(current: Lattice.Sourced<T, S>, next: Lattice.Sourced<T, S>): Lattice.Sourced<T, S> {
    const value = this.meet(current.value, next.value);

    return { value, source: ([current, next].find(candidate => this.equals(candidate.value, value)) ?? next).source };
  }

  /** Booleans where `false` is narrower: meet is AND, join is OR. For "is allowed" flags. */
  static readonly and = new Lattice<boolean>({
    description: 'boolean (narrower: false)',
    meet: (a, b) => a && b,
    join: (a, b) => a || b,
    accepts: (value): value is boolean => typeof value === 'boolean',
  });

  /** Booleans where `true` is narrower: meet is OR, join is AND. For "is required" flags. */
  static readonly or = Lattice.and.dual('boolean (narrower: true)');

  /** Numbers where the smaller is narrower (`Infinity`: no limit). For maximums: members, size, duration. */
  static readonly min = new Lattice<number>({
    description: 'number (narrower: smaller)',
    meet: (a, b) => Math.min(a, b),
    join: (a, b) => Math.max(a, b),
    accepts: (value): value is number => typeof value === 'number' && !Number.isNaN(value),
  });

  /** Numbers where the greater is narrower. For minimums: password length, retention. */
  static readonly max = Lattice.min.dual('number (narrower: greater)');

  /**
   * One of the values of `order`, listed from the widest to the narrowest, e.g.
   * `Lattice.order(['public', 'organization', 'private'])`: the meet of `public` and `organization` is `organization`
   */
  static order<const V>(order: readonly V[]): Lattice<V> {
    const rank = (value: V) => order.indexOf(value);

    return new Lattice<V>({
      description: order.map(value => JSON.stringify(value)).join(' > '),
      meet: (a, b) => order[Math.max(rank(a), rank(b))]!,
      join: (a, b) => order[Math.min(rank(a), rank(b))]!,
      accepts: (value): value is V => order.includes(value as V),
    });
  }

  /**
   * Lists treated as sets, where the smaller set is narrower: meet is the intersection, join the union. For allow
   * lists, e.g. permitted file types. Values are deduplicated (`SameValueZero`) and keep the order of the first list.
   *
   * @param element Whether an item is valid; any item by default
   */
  static intersection<V>(element: (value: unknown) => value is V = Lattice.#any): Lattice<readonly V[]> {
    return new Lattice<readonly V[]>({
      description: 'list (narrower: fewer items)',
      meet: (a, b) => [...new Set(a.filter(item => b.includes(item)))],
      join: (a, b) => [...new Set([...a, ...b])],
      accepts: (value): value is readonly V[] => Array.isArray(value) && value.every(element),
      equals: (a, b) => Lattice.#sameItems(a, b),
    });
  }

  /**
   * Lists treated as sets, where the greater set is narrower: meet is the union, join the intersection. For deny
   * lists, e.g. blocked domains, where every level may add more.
   *
   * @param element Whether an item is valid; any item by default
   */
  static union<V>(element: (value: unknown) => value is V = Lattice.#any): Lattice<readonly V[]> {
    return Lattice.intersection(element).dual('list (narrower: more items)');
  }

  /**
   * Records whose keys combine with their own lattice. A missing key is no limit: the meet keeps every key either
   * record sets, the join only the keys both set. Records with unknown keys or invalid values are not accepted.
   *
   * @param fields The lattice of each key
   */
  static record<F extends Lattice.Fields>(fields: F): Lattice<Lattice.Partial<F>> {
    type R = Lattice.Partial<F>;

    const field = (key: string) => fields[key] as Lattice<unknown>;
    // The value of the key as a list: empty when the record does not set it
    const values = (record: R, key: string): unknown[] =>
      [record as Readonly<Record<string, unknown>>].filter(set => Object.hasOwn(set, key)).map(set => set[key]);

    return new Lattice<R>({
      description: `record of ${Object.entries(fields).map(([key, lattice]) => `${key}: ${lattice.description}`).join(', ')}`,
      meet: (a, b) =>
        Object.fromEntries(Object.keys({ ...a, ...b }).map(key => [key, field(key).meetAll([...values(a, key), ...values(b, key)])])) as R,
      join: (a, b) =>
        Object.fromEntries(
          Object.keys(a)
            .filter(key => Object.hasOwn(b, key))
            .map(key => [key, field(key).join(values(a, key)[0], values(b, key)[0])]),
        ) as R,
      accepts: (value): value is R =>
        typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value) &&
        Object.entries(value).every(([key, item]) => Object.hasOwn(fields, key) && field(key).accepts(item)),
      equals: (a, b) =>
        Lattice.#sameItems(Object.keys(a), Object.keys(b)) &&
        Object.keys(a).every(key => field(key).equals(values(a, key)[0], values(b, key)[0])),
    });
  }

  /** Accepts any item */
  static #any<V>(_value: unknown): _value is V {
    return true;
  }

  /** Whether two lists hold the same items, ignoring order and repeats */
  static #sameItems<V>(a: readonly V[], b: readonly V[]): boolean {
    return a.every(item => b.includes(item)) && b.every(item => a.includes(item));
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the lattice types belong to Lattice
export namespace Lattice {
  /** What makes a {@link Lattice} */
  export interface Definition<T> {
    /** For messages, e.g. `number (narrower: smaller)` */
    readonly description: string;
    /** The narrower of two values; associative, commutative and idempotent */
    readonly meet: (a: T, b: T) => T;
    /** The wider of two values; associative, commutative and idempotent */
    readonly join: (a: T, b: T) => T;
    /** Whether a value of unknown origin is a value of the lattice */
    readonly accepts: (value: unknown) => value is T;
    /** Whether two values are the same; `Object.is` by default */
    readonly equals?: (a: T, b: T) => boolean;
  }

  /** A value and where it comes from, e.g. the layer of a settings chain */
  export interface Sourced<T, S> {
    readonly value: T;
    readonly source: S;
  }

  /** The lattice of each key of a record */
  export type Fields = Readonly<Record<string, Lattice<any>>>;  

  /** The value type of a lattice */
  export type Value<L> = L extends Lattice<infer T> ? T : never;

  /** A record of {@link Lattice.record}: any of the keys, each with a value of its lattice */
  export type Partial<F extends Fields> = { readonly [K in keyof F]?: Value<F[K]> };
}
