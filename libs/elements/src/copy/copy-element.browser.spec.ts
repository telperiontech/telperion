import { afterEach, describe, expect, it } from "vitest";

import "./copy-element";

import type { CopyElement } from "./copy-element";

describe("<tp-copy> gap between the shown value and the button", () => {
  /** The space between the shown value and the button, in px */
  const gap = async (attributes = "", css = ""): Promise<number> => {
    document.body.innerHTML = `<style>${css}</style><tp-copy style="font-size: 20px" ${attributes}><code slot="value">bcn_x</code></tp-copy>`;

    const element = document.querySelector("tp-copy") as CopyElement;
    await element.updateComplete;

    return element.shadowRoot!.querySelector("button")!.getBoundingClientRect().left - element.querySelector("code")!.getBoundingClientRect().right;
  };

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("stays when the page resets every margin, as Tailwind does", async () => {
    expect(await gap()).toBeCloseTo(8, 0);
    expect(await gap("", "* { margin: 0 }")).toBeCloseTo(8, 0);
  });

  it("follows --tp-copy-gap, or a gap set on the host, never both", async () => {
    expect(await gap("", "tp-copy { --tp-copy-gap: 16px }")).toBeCloseTo(16, 0);
    expect(await gap(`class="gap-3"`, ".gap-3 { gap: 12px }")).toBeCloseTo(12, 0);
  });

  it("takes no room without a shown value", async () => {
    document.body.innerHTML = `<tp-copy value="x"></tp-copy>`;

    const element = document.querySelector("tp-copy") as CopyElement;
    await element.updateComplete;

    expect(element.shadowRoot!.querySelector("button")!.getBoundingClientRect().left).toBeCloseTo(element.getBoundingClientRect().left, 1);
  });
});
