/**
 * #### Rounds a number up to the next "nice" value
 *
 * Gives the smallest `step × 10ⁿ` that is greater than or equal to the value, e.g. for the top of a chart axis.
 * With the default steps that is the next 1, 2 or 5 times a power of ten. Fractions follow the same rule
 * (`0.03` → `0.05`), so clamp the input when the result should not go below a floor:
 * `niceCeil(Math.max(max, 1))`.
 *
 * Like the `Math` functions, it does not throw: `0` gives `0`, `Infinity` gives `Infinity`,
 * and negative numbers and `NaN` give `NaN`.
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { niceCeil } from "@telperion/js-utils/math";
 *
 * niceCeil(3);    // 5
 * niceCeil(12);   // 20
 * niceCeil(101);  // 200
 * niceCeil(6000); // 10000
 * niceCeil(0.03); // 0.05
 *
 * niceCeil(30, [1, 2.5, 5]); // 50
 * ```
 *
 * Example as Math static:
 * ```typescript
 * import "@telperion/js-utils/math/static/nice-ceil";
 *
 * const axisMax = Math.niceCeil(Math.max(...values, 1));
 * ```
 * * * *
 * @param value number to round up
 * @param steps the nice values within one power of ten, ascending, each at least 1 and below 10 *(default `[1, 2, 5]`)*
 * @return the smallest `step × 10ⁿ` greater than or equal to `value` *(`NaN` for negative numbers and `NaN`)*
 */
export function niceCeil(value: number, steps: readonly number[] = [1, 2, 5]): number {
  const exponent = Math.floor(Math.log10(value));

  // Both powers of ten: the first may lie below value (or log10 may be one too low at an exact power of ten)
  return [exponent, exponent + 1]
    .flatMap(power => steps.map(step => scale(step, power)))
    .find(candidate => candidate >= value) ?? NaN;
}

/** `step × 10^power`, dividing for negative powers so that e.g. `5 × 10⁻²` is exactly `0.05`, not `0.05000000000000001` */
function scale(step: number, power: number): number {
  return power < 0 ? step / 10 ** -power : step * 10 ** power;
}
