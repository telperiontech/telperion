import { niceCeil } from '@telperion/js-utils/math/nice-ceil';

declare global {
  export interface Math {
    /**
     * #### Rounds a number up to the next "nice" value
     *
     * Gives the smallest `step × 10ⁿ` that is greater than or equal to the value (default steps `[1, 2, 5]`),
     * e.g. for the top of a chart axis. `0` gives `0`, negative numbers and `NaN` give `NaN`.
     *
     * * * *
     * ```typescript
     * import "@telperion/js-utils/math/static/nice-ceil";
     *
     * Math.niceCeil(12);   // 20
     * Math.niceCeil(0.03); // 0.05
     * ```
     * * * *
     * @param value number to round up
     * @param steps the nice values within one power of ten, ascending, each at least 1 and below 10
     */
    niceCeil: typeof niceCeil;
  }
}

Math.niceCeil = niceCeil;
