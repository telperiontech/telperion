import { PREDICATE_GROUPS, type Predicate, type PredicateGroupKind, type PredicateRule, type PredicateRuleOf } from '@telperion/js-utils/predicate/predicate';
import { PredicateCheck } from '@telperion/js-utils/predicate/predicate-check';
import { PredicateCore } from '@telperion/js-utils/predicate/predicate-core';
import type { PredicateContext, PredicateOperator, PredicateOperators } from '@telperion/js-utils/predicate/predicate-operator';
import type { StandardSchemaV1 } from '@telperion/js-utils/predicate/standard-schema';

/**
 * #### Predicates
 *
 * Declarative yes/no questions about records, as JSON: rules `{ field, op, value }` combined in `all`, `any` and `not`
 * groups (see {@link Predicate}). An engine made from a registry of operators tests records against predicates and
 * checks predicates of unknown origin (stored or sent JSON) against a policy; the static methods read the structure of
 * any predicate, whatever its operators, and {@link Predicates.fold} turns one into anything else (words, SQL, …).
 *
 * - Built-in operators ({@link Predicates.CORE}): `eq`, `ne`, `in`, `notIn`, `gt`, `gte`, `lt`, `lte`, `empty`,
 *   `contains`, `startsWith`; `regex` is opt-in ({@link Predicates.REGEX}). List values match when any item does.
 * - The `resolve` option says how a field name reaches a value (own key by default, {@link Predicates.path} for
 *   nested data); the `empty` option says which values count as empty.
 * - With a record type, rules are typed: the argument type follows from the operator and the field's type.
 * - `PgPredicates` of `@telperion/node-utils/pg` compiles the same predicates to Postgres `jsonb` conditions, held to
 *   the same conformance table (`@telperion/js-utils/predicate/conformance`).
 *
 * * * *
 * Example:
 * ```typescript
 * import { Predicates } from "@telperion/js-utils/predicate";
 *
 * type Task = { status: 'open' | 'done'; estimate: number; tags: string[] };
 *
 * const tasks = new Predicates<Task>();
 *
 * tasks.test({ any: [{ field: 'status', op: 'eq', value: 'done' }, { field: 'tags', op: 'in', value: ['urgent'] }] }, task);
 * // { field: 'estimate', op: 'in', value: 'x' } does not compile: in takes a list of numbers
 *
 * const { predicate, problems } = tasks.check(JSON.parse(body), { groups: ['all', 'any'], maxRules: 50 });
 *
 * Predicates.fold(predicate, { all: s => s.join(' and '), any: s => s.join(' or '), not: s => `not (${s})`, rule: r => `${r.field} ${r.op} ${r.value}` });
 * ```
 * * * *
 * @template T The records
 * @template Ops The operators, by name
 */
export class Predicates<T = Record<string, unknown>, const Ops extends PredicateOperators = typeof PredicateCore.OPS> {
  /** The built-in operators, the default of an engine */
  static readonly CORE = PredicateCore.OPS;

  /** The opt-in `regex` operator: register it as `{ ...Predicates.CORE, regex: Predicates.REGEX }` */
  static readonly REGEX: PredicateOperator<string> = PredicateCore.REGEX;

  /** The keys of the groups */
  static readonly GROUPS = PREDICATE_GROUPS;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see PredicateOperators
  readonly #ops: ReadonlyMap<string, PredicateOperator<any>>;
  readonly #resolve: (record: T, field: string) => unknown;
  readonly #empty: (value: unknown) => boolean;
  readonly #context: PredicateContext = { empty: value => this.empty(value) };

  constructor(options: Predicates.Options<T, Ops> = {}) {
    this.#ops = new Map(Object.entries(options.ops ?? Predicates.CORE));
    this.#resolve = options.resolve ?? Predicates.#own;
    this.#empty = options.empty ?? Predicates.empty;
  }

  /** The names of the engine's operators */
  get ops(): (keyof Ops & string)[] {
    return [...this.#ops.keys()];
  }

  /** Whether a value counts as empty for this engine */
  empty(value: unknown): boolean {
    return this.#empty(value);
  }

  /**
   * Whether a record satisfies a predicate. The predicate is expected to be valid (see {@link Predicates.check}).
   *
   * @throws TypeError when a rule names an operator the engine does not have
   */
  test(predicate: Predicate<PredicateRuleOf<T, Ops>>, record: T): boolean {
    return Predicates.fold<PredicateRule, boolean>(predicate, {
      all: results => results.every(Boolean),
      any: results => results.some(Boolean),
      not: result => !result,
      rule: ({ field, op, value }) => this.#operator(op).test(this.#resolve(record, field), value, this.#context),
    });
  }

  /**
   * Checks input of unknown origin (stored or sent JSON) as a predicate of this engine: its shape, its operators and
   * their arguments, which must be JSON, and the policy (fields, operators per field, groups, depth, number of rules).
   * Reports every problem instead of throwing, so a form can show them per rule and an API can answer with them.
   *
   * @returns The input as a predicate when it has no problems, else `null`; and the problems
   */
  check(input: unknown, policy: Predicates.Policy = {}): Predicates.Checked<PredicateRuleOf<T, Ops>> {
    const problems = new PredicateCheck(this.#ops, policy).problems(input);

    return { predicate: problems.length === 0 ? (input as Predicate<PredicateRuleOf<T, Ops>>) : null, problems };
  }

  /**
   * {@link Predicates.check} as a Standard Schema v1 validator, for code built on valibot, zod, ArkType or other
   * libraries that accept Standard Schema
   */
  schema(policy: Predicates.Policy = {}): StandardSchemaV1<unknown, Predicate<PredicateRuleOf<T, Ops>>> {
    return {
      '~standard': {
        version: 1,
        vendor: 'telperion',
        validate: value => Predicates.#result(this.check(value, policy)),
      },
    };
  }

  #operator(op: string): PredicateOperator<unknown> {
    return this.#ops.get(op) ?? Predicates.#unknown(op);
  }

  /** Whether a value is empty by default: `null`, `undefined`, `''` or `[]` */
  static empty(value: unknown): boolean {
    return PredicateCore.empty(value);
  }

  /**
   * Folds a predicate into one value, bottom up: each rule becomes a value, and each group combines the values of its
   * clauses. Testing, listing rules, describing in words and compiling to SQL are all folds.
   */
  static fold<R, V>(predicate: Predicate<R>, fold: Predicates.Fold<R, V>): V {
    const kind = Predicates.#kind(predicate);
    const children = () =>
      ([] as Predicate<R>[]).concat((predicate as Readonly<Record<string, Predicate<R> | readonly Predicate<R>[]>>)[kind]).map(child => Predicates.fold(child, fold));
    const nodes: Record<PredicateGroupKind | 'rule', () => V> = {
      all: () => fold.all(children()),
      any: () => fold.any(children()),
      not: () => fold.not(children()[0] as V),
      rule: () => fold.rule(predicate as R),
    };

    return nodes[kind]();
  }

  /** The rules of a predicate, nested ones too, in order */
  static rules<R>(predicate: Predicate<R>): R[] {
    return Predicates.fold<R, R[]>(predicate, { all: lists => lists.flat(), any: lists => lists.flat(), not: list => list, rule: rule => [rule] });
  }

  /** The distinct fields a predicate reads, in order */
  static fields<R extends PredicateRule>(predicate: Predicate<R>): R['field'][] {
    return [...new Set(Predicates.rules(predicate).map(rule => rule.field))];
  }

  /**
   * The same predicate with every rule replaced by what `rule` gives for it, a rule or a whole predicate; e.g. to
   * rename fields when records are copied
   */
  static map<R, S>(predicate: Predicate<R>, rule: (rule: R) => Predicate<S>): Predicate<S> {
    return Predicates.fold<R, Predicate<S>>(predicate, { all: all => ({ all }), any: any => ({ any }), not: not => ({ not }), rule });
  }

  /**
   * A `resolve` option that follows a field name split at `separator` into nested objects and lists, own keys only:
   * `Predicates.path()` reads `'owner.name'` as `record.owner.name`
   */
  static path(separator = '.'): (record: unknown, field: string) => unknown {
    return (record, field) => field.split(separator).reduce(Predicates.#own, record);
  }

  /** The value at an own key, so `__proto__` or `constructor` never reach the prototype; `undefined` for anything else */
  static #own(value: unknown, key: string): unknown {
    return typeof value === 'object' && value !== null && Object.hasOwn(value, key) ? (value as Readonly<Record<string, unknown>>)[key] : undefined;
  }

  static #kind(predicate: unknown): PredicateGroupKind | 'rule' {
    return PREDICATE_GROUPS.find(group => Object.hasOwn(predicate as object, group)) ?? 'rule';
  }

  static #unknown(op: string): never {
    throw new TypeError(`Unknown predicate operator: ${op}`);
  }

  static #result<P>({ predicate, problems }: Predicates.Checked<P>): StandardSchemaV1.Result<Predicate<P>> {
    return predicate === null ? { issues: problems.map(({ message, path }) => ({ message, path })) } : { value: predicate };
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the engine types belong to Predicates
export namespace Predicates {
  /** How an engine is made */
  export interface Options<T, Ops extends PredicateOperators> {
    /** The operators, by name; {@link Predicates.CORE} by default */
    readonly ops?: Ops;
    /** The value a rule's field names in a record; the record's own key by default, see {@link Predicates.path} */
    readonly resolve?: (record: NoInfer<T>, field: string) => unknown;
    /** Whether a value counts as empty; {@link Predicates.empty} (`null`, `undefined`, `''`, `[]`) by default */
    readonly empty?: (value: unknown) => boolean;
  }

  /** How {@link Predicates.fold} turns rules and groups into values */
  export interface Fold<R, V> {
    all(results: V[]): V;
    any(results: V[]): V;
    not(result: V): V;
    rule(rule: R): V;
  }

  /** What a field allows, see {@link Policy.allows} */
  export interface Allowed {
    /** The operators a rule over the field may use; every operator of the engine by default */
    readonly ops?: readonly string[];
    /**
     * A stricter check of an argument than the operator's own, e.g. that ids name existing options: `true` when it
     * fits, else `false` or a message
     */
    arg?(op: string, arg: unknown): boolean | string;
  }

  /** What {@link Predicates.check} allows beyond the engine's own rules; everything by default */
  export interface Policy {
    /** What a rule over `field` may do; `null` or `undefined` for a field rules may not name */
    readonly allows?: (field: string) => Allowed | null | undefined;
    /** The groups allowed; all of them by default */
    readonly groups?: readonly PredicateGroupKind[];
    /** The groups every rule sits in at least, e.g. `1` for a predicate that is always a group */
    readonly minDepth?: number;
    /** The groups a rule sits in at most */
    readonly maxDepth?: number;
    /** The rules a predicate has at least, nested ones too */
    readonly minRules?: number;
    /** The rules a predicate has at most, nested ones too */
    readonly maxRules?: number;
  }

  /** Where a problem is: keys and indexes from the root of the input, e.g. `['all', 2, 'value']` */
  export type Path = (string | number)[];

  /** What is wrong with input as a predicate */
  export interface Problem {
    /** `shape`: not a rule or group; `group`, `field`, `op`, `arg`: not allowed; `depth`, `size`: nested too deep or shallow, too many or few rules */
    readonly code: 'shape' | 'group' | 'field' | 'op' | 'arg' | 'depth' | 'size';
    readonly path: Path;
    readonly message: string;
  }

  /** The result of {@link Predicates.check} */
  export interface Checked<R> {
    /** The input when it has no problems, else `null` */
    readonly predicate: Predicate<R> | null;
    readonly problems: Problem[];
  }
}
