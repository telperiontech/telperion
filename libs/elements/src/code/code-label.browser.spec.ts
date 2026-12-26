import { afterEach, describe, expect, it } from "vitest";

import type { CodeElement } from "./code-element-base";

import "./code-core-element";

describe("<tp-code> label layout", () => {
  const setup = async (markup: string): Promise<CodeElement> => {
    document.body.innerHTML = markup;

    const element = document.querySelector("tp-code") as CodeElement;
    await element.updateComplete;
    await element.highlightComplete;

    return element;
  };
  const part = (element: CodeElement, name: string) => element.shadowRoot!.querySelector<HTMLElement>(`[part='${name}']`)!;

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("puts the header on the code: one frame, rounded only outside", async () => {
    const element = await setup(`<tp-code variant="block" label="a.ts" style="--tp-code-radius: 12px">x</tp-code>`);
    const header = part(element, "header");
    const pre = part(element, "pre");

    expect(header.getBoundingClientRect().bottom).toBeCloseTo(pre.getBoundingClientRect().top, 1);
    expect(header.getBoundingClientRect().width).toBeCloseTo(pre.getBoundingClientRect().width, 1);
    expect(getComputedStyle(header).borderTopLeftRadius).toBe("12px");
    expect(getComputedStyle(pre).borderTopLeftRadius).toBe("0px");
    expect(getComputedStyle(pre).borderBottomLeftRadius).toBe("12px");
  });

  it("keeps the header's height with and without the copy button, which always shows there", async () => {
    const plain = part(await setup(`<tp-code variant="block" label="a.ts">x</tp-code>`), "header").getBoundingClientRect().height;
    const element = await setup(`<tp-code variant="block" label="a.ts" copyable>x</tp-code>`);
    const copy = part(element, "copy-button").getBoundingClientRect();
    const header = part(element, "header").getBoundingClientRect();

    expect(header.height).toBeCloseTo(plain, 1);
    expect(getComputedStyle(part(element, "copy-button")).opacity).toBe("1");
    expect(copy.top).toBeGreaterThanOrEqual(header.top);
    expect(copy.bottom).toBeLessThanOrEqual(header.bottom);
  });

  it("wraps a long label instead of pushing the copy button out", async () => {
    const element = await setup(
      `<tp-code variant="block" label="${"long/path/".repeat(20)}a.ts" copyable style="inline-size: 240px">x</tp-code>`,
    );

    expect(part(element, "copy-button").getBoundingClientRect().right).toBeLessThanOrEqual(element.getBoundingClientRect().right);
  });

  it("styles a slotted label with the page's CSS", async () => {
    const element = await setup(
      `<style>.name { color: rgb(1, 2, 3) }</style><tp-code variant="block"><div slot="label" class="name">a.ts</div>x</tp-code>`,
    );
    const label = element.querySelector<HTMLElement>(".name")!;

    expect(label.offsetHeight).toBeGreaterThan(0);
    expect(getComputedStyle(label).color).toBe("rgb(1, 2, 3)");
  });
});
