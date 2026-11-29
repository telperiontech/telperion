import { afterEach, describe, expect, it, vi } from "vitest";

import { IconSets } from "./icon-sets";
import "./simple-icons-sprite";
import "./thesvg-sprite";

const ARROW = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><title>Arrow</title><path d="M0 0h16v16z"/></svg>`;
let counter = 0;

/** A fresh set name per test: the registry cannot unregister. */
function uniqueSet(): string {
  return `test-set-${++counter}`;
}

describe("IconSets", () => {
  afterEach(() => {
    IconSets.clear();
  });

  it("rejects the reserved names", () => {
    for (const name of IconSets.RESERVED) {
      expect(() => IconSets.register(name, { resolve: () => ARROW })).toThrow(/reserved/);
    }
  });

  it("rejects invalid and duplicate names", () => {
    expect(() => IconSets.register("Bad Name", { resolve: () => ARROW })).toThrow(/Invalid icon set name/);
    expect(() => IconSets.register("a--b", { resolve: () => ARROW })).toThrow(/Invalid icon set name/);

    const name = uniqueSet();
    IconSets.register(name, { resolve: () => ARROW });
    expect(() => IconSets.register(name, { resolve: () => ARROW })).toThrow(/already registered/);
  });

  it("registers the built-in sets", () => {
    expect(IconSets.has("simple-icons")).toBe(true);
    expect(IconSets.has("thesvg")).toBe(true);
    expect(IconSets.defaultVariant("thesvg")).toBe("default");
  });

  it("loads markup returned synchronously into the shared sprite", async () => {
    const name = uniqueSet();
    IconSets.register(name, { resolve: () => ARROW });

    const meta = await IconSets.load(name, "arrow");

    expect(meta).toEqual({ family: name, slug: "arrow", variant: undefined, viewBox: "0 0 16 16", title: "Arrow" });

    const symbol = document.getElementById(IconSets.symbolId(name, "arrow"));
    expect(symbol?.parentElement?.hasAttribute("data-tp-icons")).toBe(true);
    expect(symbol?.getAttribute("viewBox")).toBe("0 0 16 16");
  });

  it("passes slug and variant to resolve and keys the symbol by both", async () => {
    const name = uniqueSet();
    const resolve = vi.fn(() => Promise.resolve(ARROW));
    IconSets.register(name, { resolve });

    await IconSets.load(name, "arrow", "bold");

    expect(resolve).toHaveBeenCalledWith("arrow", "bold");
    expect(document.getElementById(`tp-icon-${name}--arrow--bold`)).not.toBeNull();
  });

  it("waits for a set registered after the load was requested", async () => {
    const name = uniqueSet();
    const load = IconSets.load(name, "arrow");
    const defined = IconSets.whenDefined(name);

    IconSets.register(name, { resolve: () => ARROW });

    await expect(defined).resolves.toBeUndefined();
    await expect(load).resolves.toMatchObject({ slug: "arrow" });
  });

  it("resolves each icon once and dedupes concurrent loads", async () => {
    const name = uniqueSet();
    const resolve = vi.fn(() => ARROW);
    IconSets.register(name, { resolve });

    await Promise.all([IconSets.load(name, "arrow"), IconSets.load(name, "arrow")]);
    await IconSets.load(name, "arrow");

    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it("does not cache a failure", async () => {
    const name = uniqueSet();
    const resolve = vi.fn<() => string>().mockImplementationOnce(() => { throw new Error("offline"); }).mockReturnValue(ARROW);
    IconSets.register(name, { resolve });

    await expect(IconSets.load(name, "arrow")).rejects.toThrow("offline");
    await expect(IconSets.load(name, "arrow")).resolves.toMatchObject({ title: "Arrow" });
  });

  it("rejects invalid slugs and variants without calling resolve", async () => {
    const name = uniqueSet();
    const resolve = vi.fn(() => ARROW);
    IconSets.register(name, { resolve });

    await expect(IconSets.load(name, "a b")).rejects.toThrow(/Invalid slug/);
    await expect(IconSets.load(name, "arrow", "x--y")).rejects.toThrow(/Invalid variant/);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("clears one set without touching the others", async () => {
    const [a, b] = [uniqueSet(), uniqueSet()];
    IconSets.register(a, { resolve: () => ARROW });
    IconSets.register(b, { resolve: () => ARROW });
    await IconSets.load(a, "arrow");
    await IconSets.load(b, "arrow");

    IconSets.clear(a);

    expect(document.getElementById(IconSets.symbolId(a, "arrow"))).toBeNull();
    expect(document.getElementById(IconSets.symbolId(b, "arrow"))).not.toBeNull();
    expect(IconSets.loaded(a)).toEqual([]);
    expect(IconSets.loaded(b)).toHaveLength(1);
  });
});
