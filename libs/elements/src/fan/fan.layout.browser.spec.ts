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
/** Ends the running transitions, so the boxes are where they come to rest, however slowly frames come. */
const finish = (fan: FanElement) => fan.shadowRoot!.getAnimations({ subtree: true }).forEach(animation => animation.finish());
const PLANS = `
  <tp-option value="s">S</tp-option>
  <tp-option value="pro">Professional</tp-option>
  <tp-option value="team">Team plan with a long name</tp-option>
`;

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

  describe("size", () => {
    /** Picks an option and lets the strip fold up and the trigger take its size. */
    const pick = async (fan: FanElement, option: OptionElement) => {
      fan.showPopover();
      await settle();
      finish(fan);
      option.click();
      await settle();
      await fan.updateComplete;
      finish(fan);
    };
    /** How far the option sits from the inside of the trigger's border, edge by edge. */
    const offsets = (option: Element, trigger: HTMLElement) => {
      const [o, t] = [option.getBoundingClientRect(), trigger.getBoundingClientRect()];
      const border = Number.parseFloat(getComputedStyle(trigger).borderTopWidth);

      // `|| 0`: a fraction of a pixel below zero (fractional device pixel ratio) rounds to -0.
      return [o.left - t.left - border, o.top - t.top - border, t.right - border - o.right, t.bottom - border - o.bottom]
        .map(offset => Math.round(offset) || 0);
    };

    it("takes the size of the selected option", async () => {
      const { fan, trigger, option } = await setup(`<tp-fan aria-label="Plan" value="s">${PLANS}</tp-fan>`);
      const border = Number.parseFloat(getComputedStyle(trigger).borderLeftWidth);

      near(trigger.getBoundingClientRect().width, option("s").getBoundingClientRect().width + 2 * border);

      fan.value = "team";
      // The selection is a signal: the element updates for it on the next tick.
      await settle();
      await fan.updateComplete;
      finish(fan);

      near(trigger.getBoundingClientRect().width, option("team").getBoundingClientRect().width + 2 * border);
    });

    it("animates to the size of a newly selected option", async () => {
      const { fan, trigger } = await setup(`<tp-fan aria-label="Plan" value="s" style="--tp-fan-duration: 10s">${PLANS}</tp-fan>`);

      fan.value = "team";
      // The selection is a signal: the element updates for it on the next tick.
      await settle();
      await fan.updateComplete;

      expect(trigger.getAnimations().map(animation => (animation as CSSTransition).transitionProperty)).toContain("width");
    });

    it("lands a picked option of another size on the resized trigger", async () => {
      const { fan, trigger, option } = await setup(`<tp-fan aria-label="Plan" value="s" style="position: fixed; left: 40%; top: 40%">${PLANS}</tp-fan>`);

      await pick(fan, option("team"));
      expect(offsets(option("team"), trigger)).toEqual([0, 0, 0, 0]);

      await pick(fan, option("s"));
      expect(offsets(option("s"), trigger)).toEqual([0, 0, 0, 0]);
    });

    it("keeps its end in place in right-to-left text, where it grows from", async () => {
      const { fan, trigger, option } = await setup(`<div dir="rtl"><tp-fan aria-label="Plan" value="s" style="position: fixed; right: 40%; top: 40%">${PLANS}</tp-fan></div>`);
      const end = trigger.getBoundingClientRect().right;

      await pick(fan, option("pro"));

      near(trigger.getBoundingClientRect().right, end);
      expect(offsets(option("pro"), trigger)).toEqual([0, 0, 0, 0]);
    });

    it("lands where a centred layout moves the resized trigger", async () => {
      const { fan, trigger, option } = await setup(`<div style="position: fixed; inset: 0; display: grid; place-items: center"><tp-fan aria-label="Plan" value="s">${PLANS}</tp-fan></div>`);

      await pick(fan, option("team"));
      expect(offsets(option("team"), trigger)).toEqual([0, 0, 0, 0]);

      await pick(fan, option("s"));
      expect(offsets(option("s"), trigger)).toEqual([0, 0, 0, 0]);
    });

    it("lands on a narrower trigger in right-to-left text, where the wider copy overflows to the left", async () => {
      const { fan, trigger, option } = await setup(`<div dir="rtl" style="position: fixed; inset: 0; display: grid; place-items: center"><tp-fan aria-label="Plan" value="team">${PLANS}</tp-fan></div>`);

      await pick(fan, option("s"));
      expect(offsets(option("s"), trigger)).toEqual([0, 0, 0, 0]);
    });

    it("grows along the block axis with a taller option", async () => {
      const { fan, trigger, option } = await setup(`<tp-fan aria-label="Plan" axis="block" value="a" style="position: fixed; left: 40%; top: 80px">
        <tp-option value="a">A</tp-option>
        <tp-option value="b"><div>Two</div><div>lines</div></tp-option>
      </tp-fan>`);
      const top = trigger.getBoundingClientRect().top;

      await pick(fan, option("b"));

      near(trigger.getBoundingClientRect().top, top);
      expect(offsets(option("b"), trigger)).toEqual([0, 0, 0, 0]);
    });
  });

  describe("option size", () => {
    const widths = (fan: FanElement) => [...fan.querySelectorAll("tp-option")].map(option => Math.round(option.getBoundingClientRect().width));
    const heights = (fan: FanElement) => [...fan.querySelectorAll("tp-option")].map(option => Math.round(option.getBoundingClientRect().height));

    it("keeps each option its own size by default", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Plan" value="s">${PLANS}</tp-fan>`);
      const [s, pro, team] = widths(fan);

      expect(s).toBeLessThan(pro);
      expect(pro).toBeLessThan(team);
    });

    it("makes every option as large as the largest with 1fr", async () => {
      const { fan, trigger } = await setup(`<tp-fan aria-label="Plan" value="s" style="--tp-fan-option-size: 1fr">${PLANS}</tp-fan>`);
      const [s, pro, team] = widths(fan);

      expect(new Set([s, pro, team]).size).toBe(1);
      expect(team).toBeGreaterThan(100);

      const width = trigger.getBoundingClientRect().width;

      fan.value = "team";
      await settle();
      await fan.updateComplete;

      near(trigger.getBoundingClientRect().width, width);
    });

    it("gives every option a set length", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Plan" value="s" style="--tp-fan-option-size: 120px">${PLANS}</tp-fan>`);

      expect(widths(fan)).toEqual([120, 120, 120]);
    });

    it("lands a picked option on the trigger with equal sizes", async () => {
      const { fan, trigger, option } = await setup(`<tp-fan aria-label="Plan" value="s" style="position: fixed; left: 40%; top: 40%; --tp-fan-option-size: 1fr">${PLANS}</tp-fan>`);
      const border = Number.parseFloat(getComputedStyle(trigger).borderLeftWidth);

      fan.showPopover();
      await settle();
      finish(fan);
      option("team").click();
      await settle();
      await fan.updateComplete;
      finish(fan);

      const [o, t] = [option("team").getBoundingClientRect(), trigger.getBoundingClientRect()];

      near(o.left, t.left + border);
      near(o.right, t.right - border);
    });

    it("sizes along the block axis there", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Plan" axis="block" value="a" style="position: fixed; left: 40%; top: 80px; --tp-fan-option-size: 1fr">
        <tp-option value="a">A</tp-option>
        <tp-option value="b"><div>Two</div><div>lines</div></tp-option>
      </tp-fan>`);
      const [a, b] = heights(fan);

      expect(a).toBe(b);
      expect(new Set(widths(fan)).size).toBe(1);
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
      // axe waits on timers, which WebKit's test frame slows down to a second.
    }, 20_000);
  });
});
