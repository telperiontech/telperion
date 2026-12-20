import { afterEach, describe, expect, it } from "vitest";

import type { LogicalAxis } from "@telperion/dom-utils/event/logical-axes";

import { SelectKeyboard, type SelectKeyIntent } from "./select-keyboard";

/** An element in the given writing mode and direction, whose computed style turns the arrow keys. */
const elementIn = (writingMode: string, direction: "ltr" | "rtl"): Element => {
  document.body.innerHTML = `<div style="writing-mode: ${writingMode}; direction: ${direction}"></div>`;

  return document.body.firstElementChild!;
};
const intent = (key: string, open: boolean, axis: LogicalAxis, element: Element, altKey = false): SelectKeyIntent | null =>
  SelectKeyboard.intent(new KeyboardEvent("keydown", { key, altKey }), open, false, axis, element);

describe("SelectKeyboard arrows along a logical axis", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  const cases: readonly {
    readonly name: string;
    readonly writingMode: string;
    readonly direction: "ltr" | "rtl";
    readonly axis: LogicalAxis;
    readonly next: string;
    readonly previous: string;
    readonly across: readonly string[];
  }[] = [
    { name: "block, horizontal ltr", writingMode: "horizontal-tb", direction: "ltr", axis: "block", next: "ArrowDown", previous: "ArrowUp", across: ["ArrowLeft", "ArrowRight"] },
    { name: "inline, horizontal ltr", writingMode: "horizontal-tb", direction: "ltr", axis: "inline", next: "ArrowRight", previous: "ArrowLeft", across: ["ArrowUp", "ArrowDown"] },
    { name: "inline, horizontal rtl", writingMode: "horizontal-tb", direction: "rtl", axis: "inline", next: "ArrowLeft", previous: "ArrowRight", across: ["ArrowUp", "ArrowDown"] },
    { name: "inline, vertical-rl", writingMode: "vertical-rl", direction: "ltr", axis: "inline", next: "ArrowDown", previous: "ArrowUp", across: ["ArrowLeft", "ArrowRight"] },
    { name: "block, vertical-rl", writingMode: "vertical-rl", direction: "ltr", axis: "block", next: "ArrowLeft", previous: "ArrowRight", across: ["ArrowUp", "ArrowDown"] },
  ];

  for (const { name, writingMode, direction, axis, next, previous, across } of cases) {
    describe(name, () => {
      it("moves to the next and previous option while open", () => {
        const element = elementIn(writingMode, direction);

        expect(intent(next, true, axis, element)).toEqual({ kind: "move", to: "next" });
        expect(intent(previous, true, axis, element)).toEqual({ kind: "move", to: "previous" });
      });

      it("opens on the selected option with either arrow along the axis", () => {
        const element = elementIn(writingMode, direction);

        expect(intent(next, false, axis, element)).toEqual({ kind: "open", to: "selected" });
        expect(intent(previous, false, axis, element)).toEqual({ kind: "open", to: "selected" });
      });

      it("picks and closes with Alt and the arrow toward the start, and ignores Alt with the one toward the end", () => {
        const element = elementIn(writingMode, direction);

        expect(intent(previous, true, axis, element, true)).toEqual({ kind: "pick-and-close" });
        expect(intent(next, true, axis, element, true)).toBeNull();
      });

      it("leaves the arrows across the axis alone", () => {
        const element = elementIn(writingMode, direction);

        for (const key of across) {
          expect(intent(key, true, axis, element)).toBeNull();
          expect(intent(key, false, axis, element)).toBeNull();
        }
      });
    });
  }
});
