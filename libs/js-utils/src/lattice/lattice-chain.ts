import type { Lattice } from '@telperion/js-utils/lattice/lattice';

/**
 * #### Lattice Chain
 *
 * Values set at several levels, from the widest to the narrowest (e.g. instance → organization → team), where each
 * level may only narrow what the levels above allow. Every key is defined once, with its {@link Lattice}, its
 * default and the levels that may set it; each level's values come as a layer, widest first. The chain gives the
 * effective values, which layer limits each one, and what is wrong with a change a level wants to store.
 *
 * - Values a key's levels may not set, or its lattice does not accept, are ignored, so stored values of a removed
 *   or changed key do no harm
 * - A key no layer sets has its default
 * - Several layers can share a level and name their own `source`, e.g. an organization's plan and its admin
 *
 * * * *
 * Example:
 * ```typescript
 * import { Lattice, LatticeChain } from "@telperion/js-utils/lattice";
 *
 * const settings = new LatticeChain(['instance', 'organization', 'team'], {
 *   'members.max': { lattice: Lattice.min, default: Infinity, levels: ['organization'] },
 *   'guests.allowed': { lattice: Lattice.and, default: true },
 * });
 *
 * const layers = [
 *   { level: 'instance', values: { 'guests.allowed': true } },
 *   { level: 'organization', source: 'plan', values: { 'members.max': 10 } },
 *   { level: 'organization', values: { 'members.max': 50, 'guests.allowed': false } },
 * ] as const;
 *
 * settings.effective(layers); // { 'members.max': 10, 'guests.allowed': false }
 * settings.explain('members.max', layers); // { value: 10, source: 'plan' }
 * settings.problems('organization', { 'members.max': 20 }, layers.slice(0, 2));
 * // [{ key: 'members.max', reason: 'wider', limit: { value: 10, source: 'plan' } }]
 * ```
 * * * *
 */
export class LatticeChain<const L extends string, const D extends LatticeChain.Definitions<L>> {
  /** The keys of the chain, in the order of the definitions */
  readonly keys: readonly (keyof D & string)[];

  readonly #definitions: { readonly [K in keyof D]: Required<D[K]> };

  /**
   * @param levels Every level, widest first; the levels of a definition that names none
   * @param definitions Every key, with its lattice, its default and the levels that may set it
   */
  constructor(
    readonly levels: readonly L[],
    definitions: D,
  ) {
    this.keys = Object.keys(definitions);
    this.#definitions = Object.fromEntries(
      Object.entries(definitions).map(([key, definition]) => [key, { levels, ...definition }]),
    ) as { readonly [K in keyof D]: Required<D[K]> };
  }

  /**
   * The effective value of every key along the layers, widest first
   */
  effective(layers: readonly LatticeChain.Layer<L, string>[]): LatticeChain.Values<D> {
    return Object.fromEntries(this.keys.map(key => [key, this.value(key, layers)])) as LatticeChain.Values<D>;
  }

  /**
   * The effective value of one key: the meet of the values its levels set, or its default when none does
   */
  value<K extends keyof D & string>(key: K, layers: readonly LatticeChain.Layer<L, string>[]): LatticeChain.Value<D, K> {
    return this.explain(key, layers).value;
  }

  /**
   * The effective value of one key and the layer that limits it: the last one that narrowed it, its `source` or else
   * its level. The source is `null` when no layer sets the key and the default holds.
   */
  explain<K extends keyof D & string, S extends string = never>(
    key: K,
    layers: readonly LatticeChain.Layer<L, S>[],
  ): Lattice.Sourced<LatticeChain.Value<D, K>, L | S | null> {
    const { lattice, levels, default: fallback } = this.#definition(key);
    const candidates = layers
      .filter(({ level }) => levels.includes(level))
      .map(({ level, source = level, values }) => ({ value: values[key], source }))
      .filter((candidate): candidate is Lattice.Sourced<LatticeChain.Value<D, K>, L | S> => lattice.accepts(candidate.value));

    return lattice.meetSourced<L | S | null>(candidates) ?? { value: fallback, source: null };
  }

  /**
   * What is wrong with a change of a level's values, against the layers above the level: unknown keys, keys the
   * level may not set, values the key's lattice does not accept, and values wider than the layers above allow.
   * `null` removes a value (see {@link LatticeChain.merge}) and is always allowed. Empty when the change can be stored.
   *
   * @param level The level whose values change
   * @param patch The changed values
   * @param above The layers above the level, widest first
   */
  problems<S extends string = never>(
    level: L,
    patch: Readonly<Record<string, unknown>>,
    above: readonly LatticeChain.Layer<L, S>[],
  ): LatticeChain.Problem<L | S>[] {
    return Object.entries(patch)
      .filter(([, value]) => value !== null)
      .map(([key, value]) => this.#problem(key, level, value, above))
      .filter(problem => problem !== undefined);
  }

  /**
   * The first check a value fails, in order, or `undefined` when it passes them all
   */
  #problem<S extends string>(key: string, level: L, value: unknown, above: readonly LatticeChain.Layer<L, S>[]): LatticeChain.Problem<L | S> | undefined {
    const definition = () => this.#definitions[key] as Required<LatticeChain.Definition<unknown, L>>;
    const limit = () => this.explain(key as keyof D & string, above);
    const checks: [fails: () => boolean, problem: () => LatticeChain.Problem<L | S>][] = [
      [() => !Object.hasOwn(this.#definitions, key), () => ({ key, reason: 'unknown' })],
      [() => !definition().levels.includes(level), () => ({ key, reason: 'level' })],
      [() => !definition().lattice.accepts(value), () => ({ key, reason: 'type', expected: definition().lattice.description })],
      [() => !definition().lattice.within(limit().value, value), () => ({ key, reason: 'wider', limit: limit() })],
    ];

    return checks.find(([fails]) => fails())?.[1]();
  }

  #definition<K extends keyof D & string>(key: K): LatticeChain.Definition<LatticeChain.Value<D, K>, L> & { readonly levels: readonly L[] } {
    return this.#definitions[key] as LatticeChain.Definition<LatticeChain.Value<D, K>, L> & { readonly levels: readonly L[] };
  }

  /**
   * A level's values after a change: `null` removes a key, so the layers above apply again; anything else replaces it
   */
  static merge(values: Readonly<Record<string, unknown>>, patch: Readonly<Record<string, unknown>>): Record<string, unknown> {
    return Object.fromEntries(Object.entries({ ...values, ...patch }).filter(([, value]) => value !== null));
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the chain types belong to LatticeChain
export namespace LatticeChain {
  /** One key of a chain */
  export interface Definition<T, L extends string> {
    readonly lattice: Lattice<T>;
    /** The value when no layer sets one */
    readonly default: T;
    /** The levels that may set it; every level of the chain by default */
    readonly levels?: readonly L[];
  }

  /** Every key of a chain */
  export type Definitions<L extends string> = Readonly<Record<string, Definition<any, L>>>;  

  /** The value type of a key */
  export type Value<D, K extends keyof D> = D[K] extends Definition<infer T, string> ? T : never;

  /** A value for every key */
  export type Values<D> = { readonly [K in keyof D]: Value<D, K> };

  /**
   * The values one level sets, by key; values of unknown origin (e.g. stored JSON), checked by the chain
   *
   * @template L The levels of the chain
   * @template S Where the values come from, when that is not the level itself (e.g. `'plan'`)
   */
  export interface Layer<L extends string, S extends string> {
    readonly level: L;
    /** Where the values come from, as {@link LatticeChain.explain} names it; the level when unset */
    readonly source?: S;
    readonly values: Readonly<Record<string, unknown>>;
  }

  /** Why a value of a change cannot be stored, see {@link LatticeChain.problems} */
  export type Problem<S> =
    | { readonly key: string; readonly reason: 'unknown' | 'level' }
    | { readonly key: string; readonly reason: 'type'; readonly expected: string }
    | { readonly key: string; readonly reason: 'wider'; readonly limit: Lattice.Sourced<unknown, S | null> };
}
