import { afterEach, describe, expect, it } from "vitest";

import "./icon-element";
import type { IconElement } from "./icon-element";
import { IconSets } from "./icon-sets";

/** A filled circle in the middle of a viewBox that starts above the origin, like Material Symbols'. */
const CIRCLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="M480-120q-150 0-255-105T120-480q0-150 105-255t255-105q150 0 255 105t105 255q0 150-105 255T480-120Z"/></svg>`;
/** A filled square over the whole of a viewBox at the origin, like Simple Icons'. */
const SQUARE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>`;
/** A wide icon whose viewBox starts left of and above the origin. */
const WIDE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -10 40 20"><path d="M-20-10h40v20h-40z"/></svg>`;
const SETS = { circle: CIRCLE, square: SQUARE, wide: WIDE } as const;
let registered = false;
/** One registered set for every spec: names cannot be registered twice. */
const register = () => {
  if (registered) return;
  registered = true;
  IconSets.register("browser-spec", { resolve: slug => SETS[slug as keyof typeof SETS] });
};
/** Waits for `tp-icon-load` of an icon that was just rendered. */
const loaded = (icon: IconElement) => new Promise(resolve => icon.addEventListener("tp-icon-load", resolve, { once: true }));
/** Whether the icon paints at its centre: a hit there lands on the `<use>`, not on the empty `<svg>`. */
const paintsAtCentre = (icon: IconElement) => {
  const box = icon.querySelector("svg")!.getBoundingClientRect();
  const root = icon.getRootNode() as Document | ShadowRoot;

  return root.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.localName === "use";
};

describe("<tp-icon> icon sets in a browser", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    IconSets.clear("browser-spec");
  });

  const render = async (markup: string, root: HTMLElement | ShadowRoot = document.body) => {
    register();
    root.innerHTML = markup;

    const icon = root.querySelector("tp-icon") as IconElement;
    await loaded(icon);

    return icon;
  };

  for (const [slug, width] of [["circle", 24], ["square", 24], ["wide", 48]] as const) {
    it(`draws the ${slug} icon 1em high, its width from the aspect ratio`, async () => {
      const icon = await render(`<tp-icon family="browser-spec" slug="${slug}" style="font-size: 24px"></tp-icon>`);
      const box = icon.querySelector("svg")!.getBoundingClientRect();

      expect(box.height).toBe(24);
      expect(box.width).toBe(width);
      expect(paintsAtCentre(icon)).toBe(true);
    });
  }

  it("gives the outer <svg> the symbol's size from the origin", async () => {
    const icon = await render(`<tp-icon family="browser-spec" slug="circle"></tp-icon>`);

    expect(icon.querySelector("svg")!.getAttribute("viewBox")).toBe("0 0 960 960");
  });

  it("keeps the aspect ratio when the page is laid out before the icon loads", async () => {
    const markup = Promise.withResolvers<string>();

    IconSets.register("browser-spec-late", { resolve: () => markup.promise });
    document.body.innerHTML = `<tp-icon family="browser-spec-late" slug="wide" style="font-size: 24px"></tp-icon>`;

    const icon = document.querySelector("tp-icon") as IconElement;

    await icon.updateComplete;
    // A rendering while loading: WebKit would keep an <svg> rendered without a viewBox 300px wide.
    await new Promise(resolve => setTimeout(resolve, 50));

    const done = loaded(icon);

    markup.resolve(WIDE);
    await done;

    expect(icon.querySelector("svg")!.getBoundingClientRect().width).toBe(48);
  });

  describe("inside a shadow root", () => {
    const shadowHost = () => {
      const host = document.createElement("div");
      document.body.append(host);

      return host.attachShadow({ mode: "open" });
    };

    it("draws the icon from a copy of the symbol in the root's own sprite", async () => {
      const root = shadowHost();
      const icon = await render(`<tp-icon family="browser-spec" slug="circle"></tp-icon>`, root);
      const sprite = root.firstElementChild!;
      expect(sprite.matches("svg[data-tp-icons]")).toBe(true);
      expect(sprite.querySelector("symbol")!.id).toBe(IconSets.symbolId("browser-spec", "circle"));
      expect(paintsAtCentre(icon)).toBe(true);
    });

    it("applies its own styles there: 1.5rem, the svg 1em high", async () => {
      const icon = await render(`<tp-icon family="browser-spec" slug="square"></tp-icon>`, shadowHost());

      expect(getComputedStyle(icon).display).toBe("inline-block");
      expect(getComputedStyle(icon).fontSize).toBe("24px");
      expect(icon.querySelector("svg")!.getBoundingClientRect().height).toBe(24);
    });

    it("keeps one copy per symbol, whatever the number of icons", async () => {
      const root = shadowHost();
      register();
      root.innerHTML = `<tp-icon family="browser-spec" slug="square"></tp-icon><tp-icon family="browser-spec" slug="square"></tp-icon>`;
      await Promise.all(Array.from(root.querySelectorAll("tp-icon"), icon => loaded(icon as IconElement)));

      expect(root.querySelectorAll("svg[data-tp-icons] symbol")).toHaveLength(1);
    });

    it("gets the symbol when moved into the root after it loaded", async () => {
      const icon = await render(`<tp-icon family="browser-spec" slug="circle"></tp-icon>`);
      const root = shadowHost();

      root.append(icon);

      expect(root.querySelector("svg[data-tp-icons] symbol")).not.toBeNull();
      expect(paintsAtCentre(icon)).toBe(true);
    });

    it("renders one <svg> in a copy made with cloneNode", async () => {
      const icon = await render(`<tp-icon family="browser-spec" slug="circle"></tp-icon>`);
      const root = shadowHost();
      const copy = icon.cloneNode(true) as IconElement;

      root.append(copy);
      await loaded(copy);

      expect(copy.querySelectorAll("svg")).toHaveLength(1);
      expect(paintsAtCentre(copy)).toBe(true);
    });
  });
});
