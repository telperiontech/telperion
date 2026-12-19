import { RangeValue, type RangeBounds } from "./range-value";

/**
 * Keyboard model of `<tp-range>`, after the WAI-ARIA APG slider pattern: the value a key press moves to.
 *
 * - Arrow Right / Up: one step up; Arrow Left / Down: one step down (Left and Right swap in right-to-left)
 * - Page Up / Page Down: a tenth of the range up or down, at least one step
 * - Home / End: `min` / `max`
 */
export class RangeKeyboard {
  /**
   * The value `key` moves `value` to, or `undefined` for a key the range leaves alone.
   * @param rtl Whether the range runs right to left
   */
  static next(key: string, value: number, bounds: RangeBounds, rtl: boolean): number | undefined {
    const page = Math.max(bounds.step, (bounds.max - bounds.min) / 10);
    const side = rtl ? -1 : 1;
    const moves: Readonly<Record<string, number>> = {
      ArrowRight: value + side * bounds.step,
      ArrowLeft: value - side * bounds.step,
      ArrowUp: value + bounds.step,
      ArrowDown: value - bounds.step,
      PageUp: value + page,
      PageDown: value - page,
      Home: bounds.min,
      End: bounds.max,
    };

    return [moves[key]].filter(next => next !== undefined).map(next => RangeValue.sanitize(next, bounds))[0];
  }
}
