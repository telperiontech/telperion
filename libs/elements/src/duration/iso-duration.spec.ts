import { describe, expect, it } from "vitest";

import { isoDuration } from "./iso-duration";

describe("isoDuration", () => {
  it.each([
    [0, "PT0S"],
    [200_000, "PT3M20S"],
    [1500, "PT1.5S"],
    [1234.5678, "PT1.235S"],
    [59_999.9, "PT1M"],
    [3_605_000, "PT1H5S"],
    [86_400_000, "P1D"],
    [25 * 86_400_000 + 15 * 3_600_000, "P25DT15H"],
  ])("writes %d ms as %s", (ms, expected) => {
    expect(isoDuration(ms)).toBe(expected);
  });
});
