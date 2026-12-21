import { afterEach, describe, expect, it } from "vitest";

import "./index";
import type { SelectElement } from "./select.element";
import type { OptionElement } from "./option.element";

/** Lets the debounced value assignment and the async popover `toggle` event run. */
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
/** A computed color as sRGB bytes (computed values may be oklab(), color() etc.). */
const rgba = (color: string): number[] => {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);

  return [...ctx.getImageData(0, 0, 1, 1).data];
};
/**
 * Whether a computed border width is `px` CSS pixels. At a fractional device pixel ratio (the browser
 * suite runs at 1.5), engines that snap borders to whole device pixels (WebKit) compute it snapped
 * down to them: 1px is 2/3px there.
 */
const isBorderWidth = (computed: string, px: number): boolean =>
  [px, Math.floor(px * devicePixelRatio) / devicePixelRatio].some(width => Math.abs(Number.parseFloat(computed) - width) < 1e-3);

/** The default look of `<tp-select>`, and that consumers can override every part of it. */
describe("<tp-select> default styles", () => {
  const setup = async (style = "", attributes = "") => {
    document.body.innerHTML = `
      <style>${style}</style>
      <tp-select aria-label="Fruit" value="banana" style="inline-size: 300px" ${attributes}>
        <tp-option value="apple">Apple</tp-option>
        <tp-option value="banana">Banana</tp-option>
      </tp-select>`;

    const select = document.querySelector("tp-select") as SelectElement;
    await select.updateComplete;
    await settle();

    const button = select.shadowRoot!.querySelector<HTMLElement>("[pseudo=button]")!;
    const panel = select.shadowRoot!.querySelector<HTMLElement>("tp-popover")!;
    const option = (value: string) => select.querySelector<OptionElement>(`tp-option[value="${value}"]`)!;

    select.showPopover();
    await settle();

    return { select, button, panel, option };
  };

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("stretches the trigger to the host's width", async () => {
    const { button } = await setup();

    expect(button.getBoundingClientRect().width).toBeCloseTo(300, 0);
  });

  it("opens the panel at least as wide as the trigger", async () => {
    const { button, panel } = await setup();

    expect(panel.getBoundingClientRect().width).toBeGreaterThanOrEqual(button.getBoundingClientRect().width - 0.5);
  });

  it("frames the panel with a background, a border, a radius and a shadow", async () => {
    const { panel } = await setup();
    const style = getComputedStyle(panel);

    expect(style.backgroundColor).toBe("rgb(255, 255, 255)");
    expect(style.borderTopStyle).toBe("solid");
    expect(isBorderWidth(style.borderTopWidth, 1)).toBe(true);
    expect(style.borderTopLeftRadius).not.toBe("0px");
    expect(style.boxShadow).not.toBe("none");
  });

  it("tints the selected option instead of filling it with the contrast color", async () => {
    const { option } = await setup();
    const selected = getComputedStyle(option("banana"));

    // The contrast color (black) faded to 15%: a light, see-through gray with the text left as it is
    expect(rgba(selected.backgroundColor)).toEqual([0, 0, 0, 38]);
    expect(selected.color).toBe(getComputedStyle(option("apple")).color);
  });

  it("takes the panel's variables from any ancestor", async () => {
    const { panel } = await setup(`
      body {
        --tp-select-panel-background: rgb(1, 2, 3);
        --tp-select-panel-border: 3px dashed rgb(4, 5, 6);
        --tp-select-panel-radius: 7px;
        --tp-select-panel-shadow: none;
        --tp-select-panel-min-width: 400px;
      }
    `);
    const style = getComputedStyle(panel);

    expect(style.backgroundColor).toBe("rgb(1, 2, 3)");
    expect(style.borderTopStyle).toBe("dashed");
    expect(isBorderWidth(style.borderTopWidth, 3)).toBe(true);
    expect(style.borderTopLeftRadius).toBe("7px");
    expect(style.boxShadow).toBe("none");
    expect(panel.getBoundingClientRect().width).toBeCloseTo(400, 0);
  });

  it("lets unlayered ::part rules win without !important", async () => {
    const { button, panel } = await setup(`
      tp-select::part(popover) { background: rgb(9, 9, 9); border-radius: 0; }
      tp-select::part(button) { background: rgb(8, 8, 8); }
    `);

    expect(getComputedStyle(panel).backgroundColor).toBe("rgb(9, 9, 9)");
    expect(getComputedStyle(panel).borderTopLeftRadius).toBe("0px");
    expect(getComputedStyle(button).backgroundColor).toBe("rgb(8, 8, 8)");
  });

  it("lets unlayered option rules win without !important", async () => {
    const { option } = await setup(`tp-option[selected] { background: rgb(7, 7, 7); color: rgb(250, 250, 250); }`);

    expect(getComputedStyle(option("banana")).backgroundColor).toBe("rgb(7, 7, 7)");
    expect(getComputedStyle(option("banana")).color).toBe("rgb(250, 250, 250)");
  });

  it("lightens and darkens the selection with shade", async () => {
    const solid = `tp-select { --tp-select-selection-percent: 100%; }`;
    const lightness = async (shade: number) => {
      const { select, option } = await setup(solid, `color="primary" shade="${shade}"`);
      const [r, g, b] = rgba(getComputedStyle(option("banana")).backgroundColor);

      return { mixer: select.getAttribute("mixer"), sum: r + g + b };
    };
    const [light, base, dark] = [await lightness(200), await lightness(500), await lightness(800)];

    expect([light.mixer, base.mixer, dark.mixer]).toEqual(["white", "none", "black"]);
    expect(light.sum).toBeGreaterThan(base.sum);
    expect(dark.sum).toBeLessThan(base.sum);
  });

  it("restores a solid selection through the variables", async () => {
    const { option } = await setup(`
      tp-select {
        --tp-select-selection-percent: 100%;
        --tp-select-selection-contrast-color: var(--tp-calc-contrast-color);
      }
    `, `color="contrast"`);
    const selected = getComputedStyle(option("banana"));

    expect(rgba(selected.backgroundColor)).toEqual([0, 0, 0, 255]);
    expect(rgba(selected.color)).toEqual([255, 255, 255, 255]);
  });
});
