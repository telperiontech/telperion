/**
 * The values JavaScript treats as `false`, as far as TypeScript can tell them apart (`NaN` is a `number`)
 */
export type Falsy = null | undefined | false | 0 | -0 | 0n | '';

/**
 * #### Returns whether the entered value is falsy
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { isFalsy } from "@telperion/js-utils";
 *
 * isFalsy(undefined); // true
 * isFalsy(true); // false
 * isFalsy([]) // false
 *
 * const falsyValues = ["a", undefined, "b", "", "c"].filter(isFalsy); // [undefined, ""]
 * ```
 * Static usage example:
 * ```typescript
 * import "@telperion/js-utils/boolean/static/is-falsy";
 *
 * Boolean.isFalsy(undefined); // true
 * Boolean.isFalsy(true); // false
 * Boolean.isFalsy([]) // false
 *
 * const falsyValues = ["a", undefined, "b", "", "c"].filter(Boolean.isFalsy); // [undefined, ""]
 * ```
 * * * *
 * @param value value to be checked
 */
export function isFalsy(value: unknown): boolean {
  return !value;
}
