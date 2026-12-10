/**
 * #### Cond
 *
 * Picks a result from `[when, then]` pairs, like Lisp's `cond`: the pairs are tried in order, and the first
 * whose `when` is truthy gives its `then` as the result. A flat replacement for nested ternaries.
 *
 * - `when` and `then` are each a value or a function. A function is always called (with no arguments);
 *   anything else is used as it is.
 * - Functions are lazy: a later pair's `when` or `then` runs only when the earlier pairs did not match, so it
 *   may rely on what they ruled out. Plain values are evaluated by the caller before `cond` runs.
 * - Every value is a valid result, `false`, `null`, `0` and `''` included.
 * - To return a function, wrap it in a function: `[when, () => fn]` gives `fn`.
 * - No match gives `undefined`. A default is a last pair `[true, value]`; with a literal `true` there, the
 *   result type drops `undefined`. Any other last `when` (a `boolean`, a function) keeps it.
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { cond } from "@telperion/js-utils/function/cond";
 *
 * const problem = cond(
 *   [error !== null, () => describeError(error)],
 *   [!command, () => `Unknown command: ${name ?? '(none)'}`],
 *   [!email || rest.length > 0, 'Give one email address.'],
 *   [() => !!command?.confirm && !parsed?.values.yes, () => `${name} cannot be undone: add --yes to go ahead.`],
 *   [true, null],
 * ); // string | null
 * ```
 *
 * A function given as `then` is called, never returned. To get the function itself, wrap it once more:
 * ```typescript
 * cond([bar, console.log]);       // calls console.log() and gives undefined: void | undefined
 * cond([bar, () => console.log]); // gives console.log: ((...data: any[]) => void) | undefined
 *
 * const action = cond([foo, () => getUsers], [bar, () => () => getUsers(page)]);
 * action?.(); // runs later
 * ```
 * The types catch the unwrapped form: its result is the function's return type, so calling it does not compile.
 * * * *
 * @param pairs `[when, then]` pairs, tried in order
 * @returns The `then` of the first pair whose `when` is truthy, or `undefined` when none is
 */
export function cond<P extends readonly cond.Pair[]>(...pairs: P): cond.Result<P> {
  return [...pairs, NO_MATCH]
    .map(([when, then]) => [thunk(when), thunk(then)] as const)
    .find(([when]) => when())![1]() as cond.Result<P>;
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the pair and result types belong to cond
export namespace cond {
  /** A `when` of a pair: any value, or a function whose result is checked for truthiness */
  export type When = boolean | number | bigint | string | symbol | object | null | undefined;

  /** One `[when, then]` pair; each side is a value or a function called with no arguments */
  export type Pair = readonly [when: When, then: unknown];

  /** What a `when` or `then` gives: the result of a function, any other value as it is */
  export type Value<T> = T extends (...args: never[]) => infer R ? R : T;

  /** The result of `cond`: every `then`'s value, and `undefined` unless the last `when` is a literal `true` */
  export type Result<P extends readonly Pair[]> =
    | Value<P[number][1]>
    | (P extends readonly [...Pair[], readonly [true, unknown]] ? never : undefined);
}

/** The pair after the given ones, so no match is one more match that gives `undefined` */
const NO_MATCH = [true, undefined] as const;

/** Lifts a value or a function into a function: a function as it is, any other value into one returning it */
function thunk(input: unknown): () => unknown {
  return typeof input === 'function' ? (input as () => unknown) : () => input;
}
