/**
 * What an operator may ask of the engine that runs it, so all operators share one meaning of emptiness
 */
export interface PredicateContext {
  /** Whether a value counts as empty for the engine (`Predicates` option `empty`) */
  empty(value: unknown): boolean;
}

/**
 * #### Predicate operator
 *
 * One operator of a rule: how a value passes against the rule's argument, and which arguments it takes. Register
 * operators of your own next to the built-in ones: `new Predicates({ ops: { ...Predicates.CORE, checked } })`.
 *
 * * * *
 * Example:
 * ```typescript
 * import type { PredicateOperator } from "@telperion/js-utils/predicate";
 *
 * const checked: PredicateOperator<boolean> = {
 *   test: (value, arg) => (value === true) === arg,
 *   arg: (arg): arg is boolean => typeof arg === 'boolean',
 * };
 * ```
 * * * *
 * @template A The argument
 */
export interface PredicateOperator<A = unknown> {
  /**
   * Whether the record's value passes against the rule's argument. The value is whatever the record holds (or
   * `undefined` when it lacks the field), so the test must accept any value.
   */
  test(value: unknown, arg: A, context: PredicateContext): boolean;

  /** Whether an argument fits the operator; `Predicates.check` reports rules whose argument does not */
  arg(arg: unknown): arg is A;
}

/** Operators by name */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- an operator's argument is contravariant in `test`
export type PredicateOperators = Readonly<Record<string, PredicateOperator<any>>>;
