import { afterEach, describe, expect, it } from "vitest";

import "./button.element";
import type { ButtonElement } from "./button.element";

describe("<tp-button> disabled and hover colors", () => {
  const setup = async (markup: string, scheme: "light" | "dark" = "light"): Promise<ButtonElement> => {
    document.body.innerHTML = `<div style="color-scheme: ${scheme}">${markup}<span class="probe"></span></div>`;

    const el = document.querySelector("tp-button") as ButtonElement;
    await el.updateComplete;

    return el;
  };
  /** The color `value` resolves to in the page's scheme, serialized the way the button's is. */
  const resolve = (value: string): string => {
    const probe = document.querySelector<HTMLElement>(".probe")!;
    probe.style.color = value;

    return getComputedStyle(probe).color;
  };
  /** The value of a color custom property of `el`, resolved in its scheme by a child that uses it. */
  const resolveVar = (el: Element, name: string): string => {
    const child = document.createElement("span");
    child.style.color = `var(${name})`;
    el.append(child);

    return getComputedStyle(child).color;
  };
  /** sRGB channels (0–255) of a computed color, through a canvas. */
  const rgb = (color: string): [number, number, number] => {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);

    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;

    return [r, g, b];
  };
  const luminance = (color: string): number => {
    const [r, g, b] = rgb(color).map(channel => {
      const c = channel / 255;

      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });

    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string): number => {
    const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);

    return (light + 0.05) / (dark + 0.05);
  };

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it.each(["outline", "ghost", "text"])("fades a disabled %s button 65%% towards the page", async variant => {
    const el = await setup(`<tp-button variant="${variant}" disabled>Save</tp-button>`);

    expect(getComputedStyle(el).color).toBe(resolve("color-mix(in oklab, rgb(0 0 0) 65%, Canvas)"));
  });

  it("fades towards the dark page in a dark color scheme", async () => {
    const el = await setup(`<tp-button variant="outline" disabled>Save</tp-button>`, "dark");

    expect(getComputedStyle(el).color).toBe(resolve("color-mix(in oklab, rgb(0 0 0) 65%, Canvas)"));
    expect(getComputedStyle(el).color).not.toBe(resolve("color-mix(in oklab, rgb(0 0 0) 65%, white)"));
  });

  it("keeps the text of a disabled outline button of the default color at WCAG AA", async () => {
    const el = await setup(`<tp-button variant="outline" disabled>Save</tp-button>`);

    expect(contrast(getComputedStyle(el).color, resolve("Canvas"))).toBeGreaterThanOrEqual(4.5);
  });

  it("fades a disabled solid button half way", async () => {
    const el = await setup(`<tp-button disabled>Save</tp-button>`);

    expect(getComputedStyle(el).backgroundColor).toBe(resolve("color-mix(in oklab, rgb(0 0 0) 50%, Canvas)"));
  });

  it("takes the disabled color from its custom properties", async () => {
    const el = await setup(
      `<tp-button variant="outline" disabled style="--tp-button-disabled-mixer-color: rgb(255 0 0); --tp-button-disabled-mixer-percentage: 20%">Save</tp-button>`,
    );

    expect(getComputedStyle(el).color).toBe(resolve("color-mix(in oklab, rgb(0 0 0) 20%, rgb(255 0 0))"));

  });

  it("takes an exact disabled color", async () => {
    const el = await setup(`<tp-button variant="outline" disabled style="--tp-button-disabled-color: rgb(1 2 3)">Save</tp-button>`);

    expect(getComputedStyle(el).color).toBe("rgb(1, 2, 3)");
  });

  describe("text of a solid button with its own --tp-button-color", () => {
    it.each([
      ["#1f5aa6", "white"],
      ["#ffe27a", "black"],
    ])("computes it from %s, not from the palette color", async (color, text) => {
      for (const palette of ["#000", "#fff"]) {
        const el = await setup(`<tp-button style="--tp-color-contrast: ${palette}; --tp-button-color: ${color}">Save</tp-button>`);

        expect(rgb(resolveVar(el, "--tp-button-contrast-color"))).toEqual(rgb(text));
      }
    });

    it("hovers away from that text", async () => {
      const el = await setup(`<tp-button color="warning" style="--tp-button-color: #1f5aa6">Save</tp-button>`);
      const textColor = resolveVar(el, "--tp-button-contrast-color");

      expect(contrast(resolveVar(el, "--tp-button-active-color"), textColor)).toBeGreaterThan(contrast(resolve("#1f5aa6"), textColor));
    });

    it("leaves a text color of the page's own alone", async () => {
      const el = await setup(`<tp-button style="--tp-button-color: #1f5aa6; --tp-button-contrast-color: rgb(1 2 3)">Save</tp-button>`);

      expect(rgb(resolveVar(el, "--tp-button-contrast-color"))).toEqual([1, 2, 3]);
    });
  });

  describe("hover", () => {
    /** The ends of a palette whose dark theme swaps them, as `@telperion/palette` with `$dark: swap-ends`. */
    const SWAPPED_ENDS = "--tp-color-black: light-dark(#1a1a1a, #fff); --tp-color-white: light-dark(#fff, #1a1a1a)";
    const button = (attributes: string, style: string) => `<tp-button ${attributes} style="${style}">Save</tp-button>`;
    const PALETTES = { "fixed ends": "", "swapped ends": SWAPPED_ENDS };
    const cases = Object.entries(PALETTES).flatMap(([palette, style]) =>
      (["light", "dark"] as const).map(scheme => [scheme, palette, style] as const),
    );

    it.each(cases)("moves a text button away from a %s page, with %s", async (scheme, _, style) => {
      const el = await setup(button(`variant="text" color="primary"`, style), scheme);

      expect(contrast(resolveVar(el, "--tp-button-active-color"), resolve("Canvas"))).toBeGreaterThan(
        contrast(resolveVar(el, "--tp-button-color"), resolve("Canvas")),
      );
    });

    it.each(cases.flatMap(([scheme, palette, style]) => [
      [scheme, palette, "white", `${style}; --tp-color-primary: #1f5aa6`] as const,
      [scheme, palette, "black", `${style}; --tp-color-primary: #1f9ea6`] as const,
    ]))("moves a solid button away from its text on a %s page, with %s and %s text", async (scheme, _, text, style) => {
      const el = await setup(button(`color="primary"`, style), scheme);
      const textColor = resolveVar(el, "--tp-button-contrast-color");

      expect(rgb(textColor)).toEqual(rgb(text));
      expect(contrast(resolveVar(el, "--tp-button-active-color"), textColor)).toBeGreaterThan(
        contrast(resolveVar(el, "--tp-button-color"), textColor),
      );
    });

    it.each(cases)("changes a solid button of the contrast color on a %s page, with %s, and keeps it readable", async (scheme, _, style) => {
      const el = await setup(button("", style), scheme);
      const active = resolveVar(el, "--tp-button-active-color");

      expect(rgb(active)).not.toEqual(rgb(resolveVar(el, "--tp-button-color")));
      expect(contrast(active, resolveVar(el, "--tp-button-contrast-color"))).toBeGreaterThanOrEqual(7);
    });

    it("takes the mixer from its custom property", async () => {
      const el = await setup(button(`color="primary"`, "--tp-button-active-mixer-color: rgb(255 0 0)"));

      expect(resolveVar(el, "--tp-button-active-color")).toBe(resolve("color-mix(in oklab, hsl(220 90% 56%) 80%, rgb(255 0 0) 20%)"));
    });
  });
});
