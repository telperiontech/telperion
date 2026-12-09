import { jsonEqual } from '@telperion/js-utils/object/json-equal';
import type { PredicateContext, PredicateOperator } from '@telperion/js-utils/predicate/predicate-operator';

/**
 * The built-in operators, available as `Predicates.CORE` and `Predicates.REGEX`. Each one has a Postgres twin in
 * `PgPredicates` of `@telperion/node-utils/pg`, and both are held to the same conformance table.
 */
export class PredicateCore {
  /** The built-in operators every engine gets by default */
  static readonly OPS = {
    /** The value equals the argument as JSON (`jsonEqual`; lists item by item, in order); a missing value is `null` */
    eq: PredicateCore.#operator(PredicateCore.#any, (value, arg) => jsonEqual(value ?? null, arg ?? null)),
    /** The opposite of `eq` */
    ne: PredicateCore.#operator(PredicateCore.#any, (value, arg) => !jsonEqual(value ?? null, arg ?? null)),
    /** The value, or any item of a list value, equals an item of the argument; empty values are never in */
    in: PredicateCore.#operator(PredicateCore.#list, (value, arg, context) => PredicateCore.#among(value, arg, context)),
    /** No item of the value equals an item of the argument, so empty values pass */
    notIn: PredicateCore.#operator(PredicateCore.#list, (value, arg, context) => !PredicateCore.#among(value, arg, context)),
    /** The value is greater than the argument: both numbers, or both strings (ISO dates compare as strings) */
    gt: PredicateCore.#operator(PredicateCore.#ordered, (value, arg) => PredicateCore.#comparable(value, arg) && value > arg),
    /** The value is at least the argument: both numbers, or both strings */
    gte: PredicateCore.#operator(PredicateCore.#ordered, (value, arg) => PredicateCore.#comparable(value, arg) && value >= arg),
    /** The value is less than the argument: both numbers, or both strings */
    lt: PredicateCore.#operator(PredicateCore.#ordered, (value, arg) => PredicateCore.#comparable(value, arg) && value < arg),
    /** The value is at most the argument: both numbers, or both strings */
    lte: PredicateCore.#operator(PredicateCore.#ordered, (value, arg) => PredicateCore.#comparable(value, arg) && value <= arg),
    /** Whether the value is empty (the engine's `empty` option) is the argument */
    empty: PredicateCore.#operator(PredicateCore.#boolean, (value, arg, context) => context.empty(value) === arg),
    /** The value is a string that contains the argument, case-sensitive */
    contains: PredicateCore.#operator(PredicateCore.#string, (value, arg) => typeof value === 'string' && value.includes(arg)),
    /** The value is a string that starts with the argument, case-sensitive */
    startsWith: PredicateCore.#operator(PredicateCore.#string, (value, arg) => typeof value === 'string' && value.startsWith(arg)),
  } as const;

  /**
   * The value is a string that matches the argument, a regular expression source without flags. Opt-in: a pattern
   * from users can take very long to run (ReDoS), and JavaScript and Postgres patterns differ in places.
   */
  static readonly REGEX = PredicateCore.#operator(PredicateCore.#pattern, (value, arg) => typeof value === 'string' && new RegExp(arg).test(value));

  /** Whether a value is empty by default: `null`, `undefined`, `''` or `[]` */
  static empty(value: unknown): boolean {
    return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
  }

  static #operator<A>(arg: (arg: unknown) => arg is A, test: (value: unknown, arg: A, context: PredicateContext) => boolean): PredicateOperator<A> {
    return { arg, test };
  }

  /** Whether some item of the value, empty ones left out, equals an item of the list */
  static #among(value: unknown, list: readonly unknown[], context: PredicateContext): boolean {
    return [value]
      .flat()
      .filter(item => !context.empty(item))
      .some(item => list.some(entry => jsonEqual(item, entry)));
  }

  static #comparable(value: unknown, arg: number | string): value is typeof arg {
    return typeof value === typeof arg;
  }

  static #any(arg: unknown): arg is unknown {
    return arg !== undefined;
  }

  static #list(arg: unknown): arg is readonly unknown[] {
    return Array.isArray(arg);
  }

  static #ordered(arg: unknown): arg is number | string {
    return typeof arg === 'string' || (typeof arg === 'number' && Number.isFinite(arg));
  }

  static #boolean(arg: unknown): arg is boolean {
    return typeof arg === 'boolean';
  }

  static #string(arg: unknown): arg is string {
    return typeof arg === 'string';
  }

  static #pattern(arg: unknown): arg is string {
    try {
      return typeof arg === 'string' && new RegExp(arg) instanceof RegExp;
    } catch {
      return false;
    }
  }
}
