import { describe, expect, it } from "vitest";

import { RangeValue } from "./range-value";

describe("RangeValue", () => {
  const bounds = RangeValue.bounds(0, 100, 1);

  it("uses the native defaults for what is not a number, and keeps max above min", () => {
    expect(RangeValue.bounds(NaN, NaN, NaN)).toEqual({ min: 0, max: 100, step: 1 });
    expect(RangeValue.bounds(10, 5, -1)).toEqual({ min: 10, max: 10, step: 1 });
  });

  it("clamps and snaps to the steps counted from min", () => {
    expect(RangeValue.sanitize(140, bounds)).toBe(100);
    expect(RangeValue.sanitize(-3, bounds)).toBe(0);
    expect(RangeValue.sanitize(41.6, bounds)).toBe(42);
    expect(RangeValue.sanitize(6, RangeValue.bounds(1, 20, 4))).toBe(5);
  });

  it("starts in the middle when there is no value", () => {
    expect(RangeValue.sanitize(NaN, bounds)).toBe(50);
    expect(RangeValue.sanitize(NaN, RangeValue.bounds(0, 10, 4))).toBe(4);
  });

  it("snaps down to the highest step when max is not on a step", () => {
    expect(RangeValue.sanitize(10, RangeValue.bounds(0, 10, 3))).toBe(9);
  });

  it("rounds to the decimals of min and step", () => {
    const tenths = RangeValue.bounds(0, 1, 0.1);

    expect(RangeValue.sanitize(0.1 + 0.2, tenths)).toBe(0.3);
    expect(RangeValue.sanitize(0.7, tenths)).toBe(0.7);
    expect(RangeValue.sanitize(1.05, RangeValue.bounds(0.25, 2, 0.5))).toBe(1.25);
    expect(RangeValue.decimals(1e-3)).toBe(3);
    expect(RangeValue.decimals(12)).toBe(0);
  });

  it("maps values to fractions of the track and back", () => {
    expect(RangeValue.fraction(25, bounds)).toBe(0.25);
    expect(RangeValue.fraction(5, RangeValue.bounds(5, 5, 1))).toBe(0);
    expect(RangeValue.at(0.333, bounds)).toBe(33);
  });
});
