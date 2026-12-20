import { describe, expect, it } from "vitest";

import { type FanBox, FanPosition } from "./fan-position";

const box = (x: number, y: number, width: number, height: number): FanBox => ({ x, y, width, height });
const viewport = { width: 400, height: 300 };

describe("FanPosition", () => {
  describe("open", () => {
    it("puts the strip where the selected option covers the anchor", () => {
      // Strip of three 50px options; the middle one is selected. Measured anywhere, e.g. off-screen.
      const strip = box(-1000, -500, 150, 30);
      const selected = box(-950, -500, 50, 30);
      const anchor = box(175, 100, 50, 30);
      const opening = FanPosition.open(anchor, strip, selected, viewport);

      expect(opening.origin).toEqual({ x: 125, y: 100 });
      expect(opening.shift).toEqual({ x: 0, y: 0 });
      expect(opening.clip).toEqual({ top: 0, right: 50, bottom: 0, left: 50 });
    });

    it("ignores a translation the strip and the option share", () => {
      const anchor = box(175, 100, 50, 30);
      const still = FanPosition.open(anchor, box(0, 0, 150, 30), box(50, 0, 50, 30), viewport);
      const moved = FanPosition.open(anchor, box(37, -12, 150, 30), box(87, -12, 50, 30), viewport);

      expect(moved).toEqual(still);
    });

    it("slides toward the end when the strip would pass the start of the viewport", () => {
      // The last option is selected and the anchor is near the left edge.
      const opening = FanPosition.open(box(20, 100, 50, 30), box(0, 0, 150, 30), box(100, 0, 50, 30), viewport);

      expect(opening.origin).toEqual({ x: -80, y: 100 });
      expect(opening.shift).toEqual({ x: 88, y: 0 });
    });

    it("slides toward the start when the strip would pass the end of the viewport", () => {
      // The first option is selected and the anchor is near the right edge.
      const opening = FanPosition.open(box(330, 100, 50, 30), box(0, 0, 150, 30), box(0, 0, 50, 30), viewport);

      expect(opening.origin).toEqual({ x: 330, y: 100 });
      expect(opening.shift).toEqual({ x: -88, y: 0 });
    });

    it("slides along the block axis the same way", () => {
      // A column of three 30px options; the first is selected, the anchor near the bottom.
      const opening = FanPosition.open(box(100, 250, 50, 30), box(0, 0, 50, 90), box(0, 0, 50, 30), viewport);

      expect(opening.shift).toEqual({ x: 0, y: -48 });
      expect(opening.clip).toEqual({ top: 0, right: 0, bottom: 60, left: 0 });
    });

    it("starts a strip longer than the viewport at the margin", () => {
      const opening = FanPosition.open(box(200, 100, 50, 30), box(0, 0, 500, 30), box(250, 0, 50, 30), viewport);

      expect(opening.origin.x + opening.shift.x).toBe(FanPosition.MARGIN);
    });

    it("takes another margin", () => {
      const opening = FanPosition.open(box(20, 100, 50, 30), box(0, 0, 150, 30), box(100, 0, 50, 30), viewport, FanPosition.TOP_LEFT, 0);

      expect(opening.shift).toEqual({ x: 80, y: 0 });
    });
  });

  describe("corner", () => {
    it("meets the anchor at the top right in right-to-left text", () => {
      // The selected option is 60px wide, the trigger still 40px from the option before.
      const opening = FanPosition.open(box(200, 100, 40, 30), box(0, 0, 150, 30), box(50, 0, 60, 30), viewport, { x: "right", y: "top" });

      // The right edges meet: 240 - 110 = 130 from the strip's left edge.
      expect(opening.origin).toEqual({ x: 130, y: 100 });
    });

    it("meets the anchor at the bottom when the block axis runs up", () => {
      const opening = FanPosition.open(box(200, 100, 40, 30), box(0, 0, 40, 100), box(0, 30, 40, 40), viewport, { x: "left", y: "bottom" });

      // The bottom edges meet: 130 - 70 = 60.
      expect(opening.origin).toEqual({ x: 200, y: 60 });
    });

    it("lands a picked option of another size where the resized trigger will be", () => {
      const anchor = box(200, 100, 40, 30);
      const corner = { x: "right", y: "top" } as const;
      const { origin } = FanPosition.open(anchor, box(0, 0, 150, 30), box(50, 0, 40, 30), viewport, corner);

      // Open at its origin (240 - 90 = 150), the user picks the 60px option at the strip's start.
      expect(origin.x).toBe(150);

      const closing = FanPosition.close(anchor, origin, box(150, 100, 150, 30), box(150, 100, 60, 30), corner);

      // Its right edge goes to the trigger's right edge (240), where a right-to-left trigger grows from.
      expect(150 + closing.translate.x + 60).toBe(240);
    });
  });

  describe("close", () => {
    it("moves the newly selected option onto the anchor", () => {
      const anchor = box(175, 100, 50, 30);
      const { origin } = FanPosition.open(anchor, box(0, 0, 150, 30), box(50, 0, 50, 30), viewport);
      // The strip is open at its origin; the user picks the last option.
      const closing = FanPosition.close(anchor, origin, box(125, 100, 150, 30), box(225, 100, 50, 30));

      expect(closing.translate).toEqual({ x: -50, y: 0 });
      expect(closing.clip).toEqual({ top: 0, right: 0, bottom: 0, left: 100 });
    });

    it("leaves a strip whose selected option already covers the anchor where it is", () => {
      const anchor = box(175, 100, 50, 30);
      const { origin } = FanPosition.open(anchor, box(0, 0, 150, 30), box(50, 0, 50, 30), viewport);
      const closing = FanPosition.close(anchor, origin, box(125, 100, 150, 30), box(175, 100, 50, 30));

      expect(closing.translate).toEqual({ x: 0, y: 0 });
    });
  });
});
