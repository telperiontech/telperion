import "../../testing/contrast-palette.scss";

import { afterEach, describe, expect, it } from "vitest";

import "../button/button.element";
import type { ButtonElement } from "../button/button.element";

/**
 * The shade-mixer math must resolve to real colors in every supported engine,
 * not only where `if()` or typed `attr()` exist: an
 * unsupported function makes the whole custom-property chain invalid, and the
 * solid button loses its background.
 */
describe("shade-mixer colors", () => {
  /** A computed color as sRGB bytes (computed values may be oklab(), color() etc.). */
  const rgba = (color: string): [number, number, number, number] => {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);

    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;

    return [r, g, b, a];
  };
  const setup = async (attrs: string): Promise<ButtonElement> => {
    // No transition, so a changed color is final when it is read
    document.body.innerHTML = `<tp-button ${attrs} style="transition: none">Label</tp-button>`;

    const el = document.querySelector("tp-button") as ButtonElement;
    await el.updateComplete;

    return el;
  };
  const background = (el: Element) => rgba(getComputedStyle(el).backgroundColor);
  const text = (el: Element) => rgba(getComputedStyle(el).color);
  const brightness = ([r, g, b]: number[]) => r + g + b;

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("paints the solid background with the palette color", async () => {
    const el = await setup(`color="danger"`);
    // --tp-color-danger: hsl(0 70% 50%) = rgb(217 38 38)
    const [r, g, b, a] = background(el);
    expect(a).toBe(255);
    expect(r).toBeGreaterThan(200);
    expect(g).toBeLessThan(60);
    expect(b).toBeLessThan(60);
  });

  it("lightens below shade 500 and darkens above it", async () => {
    const base = brightness(background(await setup(`color="primary"`)));
    const light = brightness(background(await setup(`color="primary" shade="200"`)));
    const dark = brightness(background(await setup(`color="primary" shade="800"`)));
    expect(light).toBeGreaterThan(base);
    expect(dark).toBeLessThan(base);
  });

  it("follows a shade change", async () => {
    const el = await setup(`color="primary" shade="800"`);
    const before = brightness(background(el));
    el.shade = 300;
    await el.updateComplete;
    expect(brightness(background(el))).toBeGreaterThan(before);
  });

  it("picks white text on dark colors and black text on light ones", async () => {
    expect(text(await setup(`color="contrast"`))).toEqual([255, 255, 255, 255]);
    expect(text(await setup(`color="danger"`))).toEqual([255, 255, 255, 255]);
    expect(text(await setup(`color="warning"`))).toEqual([0, 0, 0, 255]);
    expect(text(await setup(`color="danger" shade="100"`))).toEqual([0, 0, 0, 255]);
  });

  describe("with a @telperion/palette whose dark theme swaps its soft ends", () => {
    const INK = [26, 26, 26, 255];
    const PAPER = [250, 250, 250, 255];
    /** Renders `markup` in the palette of testing/contrast-palette.scss, in a color scheme. */
    const inPalette = async (scheme: string, markup: string, style = "") => {
      document.body.innerHTML = `<div class="contrast-palette" style="color-scheme: ${scheme}"><div style="${style}">${markup}</div></div>`;

      const el = document.querySelector("[data-text]")!;
      await (el as Partial<ButtonElement>).updateComplete;

      return text(el);
    };
    const button = (attrs: string) => `<tp-button data-text ${attrs} style="transition: none">Label</tp-button>`;
    const auto = (name: string) => `<span data-text class="bg-${name} text-auto">Label</span>`;

    it.each([
      ["light", "primary", 500, PAPER],
      ["dark", "primary", 500, PAPER],
      ["light", "warning", 500, INK],
      ["dark", "warning", 500, INK],
      // The shades flip with the scheme, and the text with them
      ["light", "primary", 100, INK],
      ["dark", "primary", 100, PAPER],
      ["light", "primary", 700, PAPER],
      ["dark", "primary", 700, INK],
    ] as const)("picks the palette's own end, in the %s scheme on %s-%i", async (scheme, color, shade, expected) => {
      expect(await inPalette(scheme, button(`color="${color}" shade="${shade}"`))).toEqual(expected);
      expect(await inPalette(scheme, auto(`${color}-${shade}`))).toEqual(expected);
    });

    it("follows a color overridden on an ancestor", async () => {
      const yellow = "--tp-color-primary: #f1c21b";

      expect(await inPalette("light", button(`color="primary"`), yellow)).toEqual(INK);
      expect(await inPalette("light", auto("primary-500"), yellow)).toEqual(INK);
    });

    it("follows it in a shade mixed where it is used, with the text on it", async () => {
      const shade = auto("primary-700");

      expect(await inPalette("light", shade)).toEqual(PAPER);
      expect(await inPalette("light", shade, "--tp-color-primary: #f1c21b")).toEqual(INK);

      const [r, g, b] = background(document.querySelector("[data-text]")!);
      expect(r).toBeGreaterThan(b);
      expect(g).toBeGreaterThan(b);
    });

    it("computes text-auto from the nearest background behind it, and inherits without one", async () => {
      expect(await inPalette("light", `<p class="bg-primary-500"><span data-text class="text-auto">Label</span></p>`)).toEqual(PAPER);
      expect(await inPalette("light", `<p class="bg-primary-500"><b class="bg-warning-500"><i data-text class="text-auto">Label</i></b></p>`)).toEqual(INK);
      expect(await inPalette("light", `<span data-text class="text-auto">Label</span>`, "color: rgb(1 2 3)")).toEqual([1, 2, 3, 255]);
    });

    it("picks as the palette does where pure black and white would pick the other", async () => {
      // Luminance 0.19: over the 0.179 of pure ends, under the 0.197 of these
      const between = "--tp-color-primary: #797979";

      expect(await inPalette("light", button(`color="primary"`), between)).toEqual(PAPER);
      expect(await inPalette("light", auto("primary-500"), between)).toEqual(PAPER);
    });
  });

  it("halves the text opacity while disabled", async () => {
    const [, , , a] = text(await setup(`color="contrast" disabled`));
    expect(a).toBeGreaterThan(100);
    expect(a).toBeLessThan(155);
  });
});
