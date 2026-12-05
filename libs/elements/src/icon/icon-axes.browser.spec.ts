import { afterEach, describe, expect, it } from "vitest";

import "./icon-element";
import type { IconElement } from "./icon-element";

/**
 * The Material Symbols axes reach `font-variation-settings` in every engine, not only where typed
 * `attr()` exists: without it the declaration would be invalid and every axis would reset.
 */
describe("<tp-icon> variation axes", () => {
  const settings = async (markup: string): Promise<string> => {
    document.body.innerHTML = markup;

    const icon = document.querySelector("tp-icon") as IconElement;
    await icon.updateComplete;

    return getComputedStyle(icon).fontVariationSettings;
  };
  /** The value of one axis, whatever quotes and spacing the engine serializes with */
  const axis = (value: string, name: string) => Number(new RegExp(`["']${name}["']\\s+(-?[\\d.]+)`).exec(value)?.[1]);

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("uses the defaults", async () => {
    const value = await settings(`<tp-icon family="material">home</tp-icon>`);

    expect(axis(value, "wght")).toBe(400);
    expect(axis(value, "GRAD")).toBe(0);
    expect(axis(value, "opsz")).toBe(24);
    expect(axis(value, "FILL")).toBe(0);
  });

  it("applies the attributes", async () => {
    const value = await settings(`<tp-icon family="material" weight="700" grade="-25" optical-size="48" filled>home</tp-icon>`);

    expect(axis(value, "wght")).toBe(700);
    expect(axis(value, "GRAD")).toBe(-25);
    expect(axis(value, "opsz")).toBe(48);
    expect(axis(value, "FILL")).toBe(1);
  });

  it("follows a property change", async () => {
    await settings(`<tp-icon family="material">home</tp-icon>`);

    const icon = document.querySelector("tp-icon") as IconElement;

    icon.weight = 200;
    await icon.updateComplete;
    expect(axis(getComputedStyle(icon).fontVariationSettings, "wght")).toBe(200);
  });
});
