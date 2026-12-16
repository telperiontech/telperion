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

  it.each([
    ["light", "rgb(0 0 0)"],
    ["dark", "rgb(255 255 255)"],
  ] as const)("mixes the hover color of a solid button away from a %s page", async (scheme, mixer) => {
    const el = await setup(`<tp-button color="primary">Save</tp-button>`, scheme);

    expect(resolveVar(el, "--tp-button-active-color")).toBe(
      resolve(`color-mix(in oklab, hsl(220 90% 56%) 80%, ${mixer} 20%)`),
    );
  });
});
