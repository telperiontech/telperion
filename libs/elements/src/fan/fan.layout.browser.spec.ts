import { afterEach, describe, expect, it } from "vitest";
import axe from "axe-core";

import "./index";
import type { OptionElement } from "../select/option.element";
import type { FanElement } from "./fan.element";

/** Lets the async popover `toggle` event and the animation (shortened below) run. */
const settle = (ms = 60) => new Promise(resolve => setTimeout(resolve, ms));
const SIZES = `
  <tp-option value="xs">XS</tp-option>
  <tp-option value="s">S</tp-option>
  <tp-option value="m">M</tp-option>
  <tp-option value="l">L</tp-option>
  <tp-option value="xl">XL</tp-option>
`;
/** The WCAG A / AA rules: page-level best practices (landmarks, …) do not apply to a component. */
const WCAG = { runOnly: { type: "tag" as const, values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } };
const setup = async (markup: string) => {
  document.body.innerHTML = `<style>tp-fan { --tp-fan-duration: 1ms; }</style>${markup}`;

  const fan = document.querySelector("tp-fan") as FanElement;
  await fan.updateComplete;
  await settle();

  const shadow = fan.shadowRoot!;

  return {
    fan,
    trigger: shadow.querySelector<HTMLElement>("[part=trigger]")!,
    strip: shadow.querySelector<HTMLElement>("[part=strip]")!,
    anchor: shadow.querySelector("tp-selected-content")!,
    option: (value: string) => fan.querySelector<OptionElement>(`tp-option[value="${value}"]`)!,
    open: async () => {
      fan.showPopover();
      await settle();
      await fan.updateComplete;
    },
  };
};
const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThan(1);

describe("<tp-fan> layout", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  describe("placement", () => {
    it("opens with the selected option over the trigger, the others around it", async () => {
      const { anchor, option, open } = await setup(`<tp-fan aria-label="Size" value="m" style="position: fixed; left: 40%; top: 40%">${SIZES}</tp-fan>`);

      await open();

      const selected = option("m").getBoundingClientRect();
      const box = anchor.getBoundingClientRect();

      near(selected.x, box.x);
      near(selected.y, box.y);
      expect(option("s").getBoundingClientRect().right).toBeLessThanOrEqual(selected.x + 1);
      expect(option("l").getBoundingClientRect().x).toBeGreaterThanOrEqual(selected.right - 1);
    });

    it("stacks the options on the block axis", async () => {
      const { anchor, option, open, strip } = await setup(`<tp-fan aria-label="Size" axis="block" value="m" style="position: fixed; left: 40%; top: 80px">${SIZES}</tp-fan>`);

      await open();

      const selected = option("m").getBoundingClientRect();
      // The test frame may be too short for the column: then it slides, and the option with it.
      const [, shift = "0"] = strip.style.getPropertyValue("--tp-fan-calc-open-translate").split(" ");

      near(selected.y, anchor.getBoundingClientRect().y + Number.parseFloat(shift));
      expect(option("l").getBoundingClientRect().y).toBeGreaterThanOrEqual(selected.bottom - 1);
    });

    it("slides along to stay in the viewport near its start", async () => {
      const { strip, open } = await setup(`<tp-fan aria-label="Size" value="xl" style="position: fixed; left: 0; top: 100px">${SIZES}</tp-fan>`);

      await open();

      near(strip.getBoundingClientRect().x, 8);
    });

    it("slides along to stay in the viewport near its end", async () => {
      const { strip, open } = await setup(`<tp-fan aria-label="Size" value="xs" style="position: fixed; right: 0; top: 100px">${SIZES}</tp-fan>`);

      await open();

      near(strip.getBoundingClientRect().right, document.documentElement.clientWidth - 8);
    });

    it("moves the picked option onto the trigger as it folds up", async () => {
      const { fan, anchor, option, open, strip } = await setup(`<tp-fan aria-label="Size" value="m" style="position: fixed; left: 40%; top: 40%">${SIZES}</tp-fan>`);

      await open();
      option("xl").click();

      // Read the target of the closing animation: the custom property the styles move to.
      const translate = strip.style.getPropertyValue("--tp-fan-calc-closed-translate");
      const shift = option("m").getBoundingClientRect().x - option("xl").getBoundingClientRect().x;
      await settle();
      await fan.updateComplete;

      expect(Number.parseFloat(translate)).toBeCloseTo(shift, 0);
      expect(fan.value).toBe("xl");
      expect(anchor.textContent?.trim()).toBe("XL");
    });
  });

  describe("accessibility", () => {
    it("is a combobox controlling a listbox with the orientation of the axis", async () => {
      const { trigger, strip } = await setup(`<tp-fan aria-label="Size">${SIZES}</tp-fan>`);

      expect(trigger.getAttribute("role")).toBe("combobox");
      expect(trigger.getAttribute("aria-controls")).toBe(strip.id);
      expect(strip.getAttribute("role")).toBe("listbox");
      expect(strip.getAttribute("aria-orientation")).toBe("horizontal");
    });

    it("is vertical on the block axis", async () => {
      const { strip } = await setup(`<tp-fan aria-label="Size" axis="block">${SIZES}</tp-fan>`);

      expect(strip.getAttribute("aria-orientation")).toBe("vertical");
    });

    it("expands while open and points at the active option", async () => {
      const { trigger, option, open } = await setup(`<tp-fan aria-label="Size" value="m">${SIZES}</tp-fan>`);

      await open();

      expect(trigger.getAttribute("aria-expanded")).toBe("true");
      expect(trigger.ariaActiveDescendantElement).toBe(option("m"));
    });

    it("has no WCAG violations, closed or open", async () => {
      const { fan, open } = await setup(`<tp-fan aria-label="Size" value="m">${SIZES}</tp-fan>`);

      expect((await axe.run(fan, WCAG)).violations).toEqual([]);

      await open();

      expect((await axe.run(fan, WCAG)).violations).toEqual([]);
    });
  });
});
