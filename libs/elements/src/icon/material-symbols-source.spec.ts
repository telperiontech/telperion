import { afterEach, describe, expect, it } from "vitest";

import { MaterialSymbols } from "./material-symbols-source";

const injected = () => Array.from(document.head.querySelectorAll("[data-tp-material-symbols]"));

describe("MaterialSymbols", () => {
  afterEach(() => {
    MaterialSymbols.reset();
  });

  it("adds nothing while no source is set", () => {
    MaterialSymbols.request("outlined");

    expect(injected()).toEqual([]);
  });

  it("declares the @font-face of a requested variant from a font source", () => {
    MaterialSymbols.setSource({ font: variant => `/fonts/${variant}.woff2` });
    MaterialSymbols.request("round");

    const [style] = injected();
    expect(style.tagName).toBe("STYLE");
    expect(style.getAttribute("data-tp-material-symbols")).toBe("round");
    expect(style.textContent).toContain("font-family: 'Material Symbols Rounded'");
    expect(style.textContent).toContain('src: url("/fonts/round.woff2")');
  });

  it("links the stylesheet of a requested variant from a css source", () => {
    MaterialSymbols.setSource({ css: variant => `/fonts/${variant}.css` });
    MaterialSymbols.request("sharp");

    const [link] = injected() as HTMLLinkElement[];
    expect(link.tagName).toBe("LINK");
    expect(link.rel).toBe("stylesheet");
    expect(link.getAttribute("href")).toBe("/fonts/sharp.css");
  });

  it("loads only the requested variants, once each", () => {
    MaterialSymbols.setSource({ font: variant => `/fonts/${variant}.woff2` });
    MaterialSymbols.request("outlined");
    MaterialSymbols.request("outlined");

    expect(injected().map(n => n.getAttribute("data-tp-material-symbols"))).toEqual(["outlined"]);
  });

  it("switches variants already on the page to a new source, and removes them with null", () => {
    MaterialSymbols.request("outlined");
    MaterialSymbols.setSource({ font: () => "/a.woff2" });
    expect(injected()[0].textContent).toContain("/a.woff2");

    MaterialSymbols.setSource({ css: () => "/b.css" });
    expect(injected()).toHaveLength(1);
    expect(injected()[0].getAttribute("href")).toBe("/b.css");

    MaterialSymbols.setSource(null);
    expect(injected()).toEqual([]);
  });

  it("ignores names that are not Material variants", () => {
    MaterialSymbols.setSource({ font: () => "/a.woff2" });
    MaterialSymbols.request("mono");

    expect(injected()).toEqual([]);
  });
});
