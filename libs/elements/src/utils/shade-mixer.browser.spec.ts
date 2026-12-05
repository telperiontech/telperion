import { afterEach, describe, expect, it } from "vitest";

import "../button/button.element";
import type { ButtonElement } from "../button/button.element";

/**
 * The shade-mixer math must resolve to real colors in every supported engine,
 * not only where `if()`, typed `attr()` or `contrast-color()` exist: an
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

  it("halves the text opacity while disabled", async () => {
    const [, , , a] = text(await setup(`color="contrast" disabled`));
    expect(a).toBeGreaterThan(100);
    expect(a).toBeLessThan(155);
  });
});
