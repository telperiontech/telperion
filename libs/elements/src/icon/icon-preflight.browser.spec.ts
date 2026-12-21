import { afterEach, describe, expect, it } from "vitest";

import "./icon-element";
import type { IconElement } from "./icon-element";
import { IconSets } from "./icon-sets";

/** A filled square over the whole of its viewBox. */
const SQUARE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>`;
/** What Tailwind v4's preflight does to every svg, in its own layer. */
const PREFLIGHT = new CSSStyleSheet();

PREFLIGHT.replaceSync(`@layer base { img, svg, video { display: block; vertical-align: middle; } }`);

IconSets.register("preflight-spec", { resolve: () => SQUARE });

/** Waits for `tp-icon-load` of an icon that was just rendered. */
const loaded = (icon: IconElement) => new Promise(resolve => icon.addEventListener("tp-icon-load", resolve, { once: true }));

/** An icon in a line of text: its svg's display, the icon's height and where the svg ends against the icon. */
const renderInLine = async () => {
  document.body.innerHTML = `<p style="font-size: 24px; line-height: 2"><span>Text</span><tp-icon family="preflight-spec" slug="square"></tp-icon></p>`;

  const icon = document.querySelector("tp-icon") as IconElement;
  await loaded(icon);

  const svg = icon.querySelector("svg")!;
  const box = icon.getBoundingClientRect();

  return { display: getComputedStyle(svg).display, height: box.height, offset: svg.getBoundingClientRect().bottom - box.bottom };
};

describe("<tp-icon> under Tailwind's preflight", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== PREFLIGHT);
  });

  it("keeps its inline svg, a little below the baseline as without preflight", async () => {
    const plain = await renderInLine();

    document.adoptedStyleSheets = [...document.adoptedStyleSheets, PREFLIGHT];

    const preflight = await renderInLine();

    expect(preflight).toEqual(plain);
    expect(preflight.display).toBe("inline");
  });
});
