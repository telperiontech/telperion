import type { PredicateOperator } from '@telperion/js-utils/predicate/predicate-operator';

/**
 * #### Predicate rule
 *
 * One test of one value of a record: the value named by `field` passes the operator `op` against the argument `value`,
 * e.g. `{ field: 'status', op: 'in', value: ['open', 'review'] }`. Plain JSON, so it can be stored, sent, validated
 * (see `Predicates.check`) and compiled to other targets such as SQL.
 *
 * @template F Field names
 * @template O Operator names
 * @template A The argument
 */
export interface PredicateRule<F extends string = string, O extends string = string, A = unknown> {
  readonly field: F;
  readonly op: O;
  readonly value: A;
}

/** The keys of the groups of a predicate, see {@link PredicateGroup} */
export const PREDICATE_GROUPS = ['all', 'any', 'not'] as const;

/** A key of a group of a predicate: `all`, `any` or `not` */
export type PredicateGroupKind = (typeof PREDICATE_GROUPS)[number];

/**
 * #### Predicate group
 *
 * Clauses combined under one key: every clause holds (`all`; an empty list holds), at least one does (`any`; an empty
 * list fails), or the clause does not (`not`).
 *
 * @template R The rules
 */
export type PredicateGroup<R = PredicateRule> =
  | { readonly all: readonly Predicate<R>[] }
  | { readonly any: readonly Predicate<R>[] }
  | { readonly not: Predicate<R> };

/**
 * #### Predicate
 *
 * A declarative yes/no question about a record, as JSON: a rule, or a group of nested predicates, e.g.
 * `{ any: [{ field: 'status', op: 'eq', value: 'done' }, { not: { field: 'tags', op: 'empty', value: true } }] }`.
 *
 * @template R The rules
 */
export type Predicate<R = PredicateRule> = R | PredicateGroup<R>;

/**
 * #### Predicate arguments
 *
 * The argument type of the generic built-in operators for a value of type `V`; `never` when the operator does not
 * apply to such a value (e.g. `gt` on a boolean). Operators not listed here take the argument their
 * {@link PredicateOperator} declares. Augment it to type an operator of your own by the value it reads:
 *
 * ```typescript
 * declare module '@telperion/js-utils/predicate/predicate' {
 *   interface PredicateArgs<V> {
 *     before: Extract<V, string>;
 *   }
 * }
 * ```
 *
 * @template V The type of the value the rule reads
 */
export interface PredicateArgs<V> {
  eq: V;
  ne: V;
  in: readonly (unknown extends V ? unknown : NonNullable<V extends readonly (infer I)[] ? I : V>)[];
  notIn: readonly (unknown extends V ? unknown : NonNullable<V extends readonly (infer I)[] ? I : V>)[];
  gt: unknown extends V ? number | string : Extract<V, number | string>;
  gte: unknown extends V ? number | string : Extract<V, number | string>;
  lt: unknown extends V ? number | string : Extract<V, number | string>;
  lte: unknown extends V ? number | string : Extract<V, number | string>;
  empty: boolean;
  contains: unknown extends V ? string : [Extract<V, string>] extends [never] ? never : string;
  startsWith: unknown extends V ? string : [Extract<V, string>] extends [never] ? never : string;
  regex: unknown extends V ? string : [Extract<V, string>] extends [never] ? never : string;
}

/**
 * The argument of operator `O` of the operators `Ops` for a value of type `V`: from {@link PredicateArgs} when it lists
 * the operator, else the argument the operator declares
 */
export type PredicateArgOf<Ops, O extends keyof Ops, V> = O extends keyof PredicateArgs<V>
  ? PredicateArgs<V>[O]
  : Ops[O] extends PredicateOperator<infer A>
    ? A
    : never;

/**
 * #### Rules of a record type
 *
 * Every valid rule over records of type `T` with the operators `Ops`: one member per field and operator, with the
 * argument type the operator takes for that field's type. `{ field: 'estimate', op: 'in', value: 'x' }` does not
 * compile for `T = { estimate: number }`. With `T = Record<string, unknown>` (the default of `Predicates`) any field
 * takes any operator.
 *
 * @template T The records
 * @template Ops The operators, by name
 */
export type PredicateRuleOf<T, Ops> = {
  [F in keyof T & string]: {
    [O in keyof Ops & string]: [PredicateArgOf<Ops, O, T[F]>] extends [never] ? never : PredicateRule<F, O, PredicateArgOf<Ops, O, T[F]>>;
  }[keyof Ops & string];
}[keyof T & string];
