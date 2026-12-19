/** The bounds and step a `<tp-range>` value is kept in */
export interface RangeBounds {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/**
 * The number model of `<tp-range>`, after the native `<input type="range">`: a value is clamped to
 * `min`–`max` and snapped to the steps counted from `min`, rounded to the decimals of `min` and `step`, so
 * `0.1 + 0.2` is `0.3` and not `0.30000000000000004`.
 */
export class RangeValue {
  /** The bounds with the native defaults for what is not a number: 0–100, step 1; `max` never below `min` */
  static bounds(min: number, max: number, step: number): RangeBounds {
    const low = Number.isFinite(min) ? min : 0;
    const high = Number.isFinite(max) ? max : 100;

    return { min: low, max: Math.max(low, high), step: Number.isFinite(step) && step > 0 ? step : 1 };
  }

  /**
   * `value` in the bounds: clamped and snapped to a step. A value that is not a number is the middle, as a
   * native range starts. The highest step may fall short of `max`: values above it snap down to it.
   */
  static sanitize(value: number, { min, max, step }: RangeBounds): number {
    const wanted = Number.isFinite(value) ? value : min + (max - min) / 2;
    const steps = Math.round((Math.min(Math.max(wanted, min), max) - min) / step);
    const top = Math.floor((max - min) / step + 1e-9);

    return RangeValue.round(min + Math.min(steps, top) * step, Math.max(RangeValue.decimals(min), RangeValue.decimals(step)));
  }

  /** Where `value` lies between `min` and `max`, from 0 to 1 (0 when they are equal) */
  static fraction(value: number, { min, max }: RangeBounds): number {
    return max === min ? 0 : (value - min) / (max - min);
  }

  /** The value at `fraction` (0 to 1) of the way from `min` to `max`, sanitized */
  static at(fraction: number, bounds: RangeBounds): number {
    return RangeValue.sanitize(bounds.min + fraction * (bounds.max - bounds.min), bounds);
  }

  /** How many decimals a number is written with: `0.25` has 2, `1e-3` has 3 */
  static decimals(value: number): number {
    const [mantissa, exponent = '0'] = String(value).split('e');
    const fraction = mantissa.split('.')[1] ?? '';

    return Math.max(0, fraction.length - Number(exponent));
  }

  static round(value: number, decimals: number): number {
    return Number(value.toFixed(Math.min(decimals, 100)));
  }
}
