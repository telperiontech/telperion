import { afterEach, describe, expect, it } from "vitest";

import "./index";
import type { OptionElement } from "../select/option.element";
import type { FanElement } from "./fan.element";

/** Lets the signal-driven updates run. */
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
/** A computed color as sRGB bytes (computed values may be oklab(), color() etc.). */
const rgba = (color: string): number[] => {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;

  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);

  return [...ctx.getImageData(0, 0, 1, 1).data];
};
const SIZES = `
  <tp-option value="s">S</tp-option>
  <tp-option value="m">M</tp-option>
`;
const setup = async (attributes: string, style = "") => {
  document.body.innerHTML = `<style>${style}</style><tp-fan aria-label="Size" value="m" ${attributes}>${SIZES}</tp-fan>`;

  const fan = document.querySelector("tp-fan") as FanElement;

  await fan.updateComplete;
  await settle();

  return {
    fan,
    /** The background of the selected option: its copy in the trigger, and the option in the strip. */
    selection: () => [
      getComputedStyle(fan.shadowRoot!.querySelector("tp-selected-content tp-option")!).backgroundColor,
      getComputedStyle(fan.querySelector<OptionElement>("tp-option[value=m]")!).backgroundColor,
    ].map(rgba),
  };
};
const SOLID = "tp-fan { --tp-fan-selection-percent: 100%; }";

/** `<tp-fan>` on the shared palette: `color`, `shade` and custom tokens tint the selected option. */
describe("<tp-fan> colors", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("tints the selected option with the contrast color by default, in the trigger and in the strip", async () => {
    const { selection } = await setup("");

    // Black faded to 15%
    expect(selection()).toEqual([[0, 0, 0, 38], [0, 0, 0, 38]]);
  });

  it("takes the tint from color", async () => {
    const { selection } = await setup(`color="primary"`, SOLID);
    const [copy, strip] = selection();

    expect(copy).toEqual(strip);
    // The primary blue: more blue than red
    expect(copy[2]).toBeGreaterThan(copy[0]);
  });

  it("lightens and darkens the selection with shade", async () => {
    const sum = async (shade: number) => {
      const { fan, selection } = await setup(`color="primary" shade="${shade}"`, SOLID);
      const [[r, g, b]] = selection();

      return { mixer: fan.getAttribute("mixer"), sum: r + g + b };
    };
    const [light, base, dark] = [await sum(200), await sum(500), await sum(800)];

    expect([light.mixer, base.mixer, dark.mixer]).toEqual(["white", "none", "black"]);
    expect(light.sum).toBeGreaterThan(base.sum);
    expect(dark.sum).toBeLessThan(base.sum);
  });

  it("follows a custom token that supplies its own --tp-element-color", async () => {
    const { selection } = await setup(`color="brand"`, `${SOLID} tp-fan[color="brand"] { --tp-element-color: rgb(200 0 100); }`);

    expect(selection()).toEqual([[200, 0, 100, 255], [200, 0, 100, 255]]);
  });
});
