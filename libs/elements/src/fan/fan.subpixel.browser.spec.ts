import { afterEach, describe, expect, it } from "vitest";

import "./index";
import type { OptionElement } from "../select/option.element";
import type { FanElement } from "./fan.element";

/** Lets the async popover `toggle` event run. */
const settle = (ms = 60) => new Promise(resolve => setTimeout(resolve, ms));
/** Ends the running transitions, so the boxes are where they come to rest. */
const finish = (fan: FanElement) => fan.shadowRoot!.getAnimations({ subtree: true }).forEach(animation => animation.finish());
/** The box inside an element's border, from its fractional border widths (not the rounded clientLeft). */
const contentBox = (element: Element) => {
  const { x, y, width, height } = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  const [top, right, bottom, left] = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].map(parseFloat);

  return { x: x + left, y: y + top, width: width - left - right, height: height - top - bottom };
};
/**
 * Boxes match to a twentieth of a pixel, what layout rounding leaves (WebKit lays out in 1/64 device
 * pixels): a third of a pixel off shows as a sliver of the trigger's border.
 */
const expectSameBox = (actual: DOMRect | ReturnType<typeof contentBox>, expected: ReturnType<typeof contentBox>) => {
  for (const key of ["x", "y", "width", "height"] as const) {
    expect(Math.abs(actual[key] - expected[key]), key).toBeLessThan(0.05);
  }
};
const THEMES = `
  <tp-option value="auto">A</tp-option>
  <tp-option value="light">L</tp-option>
  <tp-option value="dark">D</tp-option>
`;

/**
 * At a fractional device pixel ratio (the browser suite runs at 1.5), engines that snap borders to
 * whole device pixels (WebKit, newer Chrome) draw a 1px border one device pixel wide: 2/3 of a CSS
 * pixel, while `clientLeft` still reports 1. With a fan at a fractional position, the strip must
 * still land on the trigger exactly, or the trigger's border peeks out beside it.
 */
describe("<tp-fan> at fractional pixels", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  const setup = async () => {
    document.body.innerHTML = `
      <style>tp-fan { --tp-fan-duration: 1ms; }</style>
      <tp-fan aria-label="Theme" value="light" style="position: fixed; left: 158.97px; top: 52.5px">${THEMES}</tp-fan>`;

    const fan = document.querySelector("tp-fan") as FanElement;

    await fan.updateComplete;
    await settle();

    return {
      fan,
      trigger: fan.shadowRoot!.querySelector<HTMLElement>("[part=trigger]")!,
      option: (value: string) => fan.querySelector<OptionElement>(`tp-option[value="${value}"]`)!,
    };
  };

  it("runs at a fractional device pixel ratio", () => {
    expect(devicePixelRatio).toBe(1.5);
  });

  it("opens with the selected option exactly over the trigger's content box", async () => {
    const { fan, trigger, option } = await setup();

    fan.showPopover();
    await settle();
    finish(fan);

    expectSameBox(option("light").getBoundingClientRect(), contentBox(trigger));
  });

  it("folds the picked option exactly onto the trigger", async () => {
    const { fan, trigger, option } = await setup();

    fan.showPopover();
    await settle();
    finish(fan);
    option("dark").click();
    await settle();
    finish(fan);
    await settle();
    finish(fan);

    // The strip is hidden once folded: its last place is where the option came to rest.
    expectSameBox(option("dark").getBoundingClientRect(), contentBox(trigger));
  });
});
