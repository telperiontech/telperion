import { afterEach, describe, expect, it } from "vitest";

import "./button.element";
import type { ButtonElement } from "./button.element";

describe("<tp-button> layout", () => {
  const setup = async (markup: string): Promise<ButtonElement> => {
    document.body.innerHTML = markup;

    const el = document.querySelector("tp-button") as ButtonElement;
    await el.updateComplete;

    return el;
  };
  const centerY = (el: Element): number => {
    const rect = el.getBoundingClientRect();

    return rect.top + rect.height / 2;
  };

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("lays out its content as a centred inline flex row with a gap", async () => {
    const el = await setup(`<tp-button style="font-size: 16px">Save</tp-button>`);
    const style = getComputedStyle(el);

    expect(style.display).toBe("inline-flex");
    expect(style.alignItems).toBe("center");
    expect(style.justifyContent).toBe("center");
    expect(style.columnGap).toBe("8px");
  });

  it("centres a larger icon on the text's line, a gap apart", async () => {
    const el = await setup(
      `<tp-button variant="outline" style="font-size: 16px; line-height: 1.5">` +
        `<span class="icon" style="display: inline-block; font-size: 24px; line-height: 1">X</span>` +
        ` <span class="label">Invite member</span>` +
        `</tp-button>`,
    );
    const icon = el.querySelector(".icon") as HTMLElement;
    const label = el.querySelector(".label") as HTMLElement;

    expect(Math.abs(centerY(icon) - centerY(label))).toBeLessThanOrEqual(1);
    expect(label.getBoundingClientRect().left - icon.getBoundingClientRect().right).toBeCloseTo(8, 0);
  });

  it("keeps a text-only button as tall as its line plus padding", async () => {
    const el = await setup(`<tp-button style="font-size: 16px; line-height: 24px">Save</tp-button>`);

    // 24px line + 2 * 0.5em padding + 2 * 1px border
    expect(el.getBoundingClientRect().height).toBeCloseTo(42, 0);
  });

  it("keeps the text variant without padding", async () => {
    const el = await setup(`<tp-button variant="text" style="font-size: 16px; line-height: 24px">More</tp-button>`);

    // 24px line + 2 * 1px border
    expect(el.getBoundingClientRect().height).toBeCloseTo(26, 0);
  });

  it("lets utility classes in a later layer override the layout", async () => {
    // The layer order a Tailwind v4 build declares
    const el = await setup(
      `<style>
        @layer theme, base, components, utilities;
        @layer utilities { .flex { display: flex; } .gap-1 { gap: 4px; } }
      </style>
      <tp-button class="flex gap-1">Save</tp-button>`,
    );
    const style = getComputedStyle(el);

    expect(style.display).toBe("flex");
    expect(style.columnGap).toBe("4px");
  });
});
