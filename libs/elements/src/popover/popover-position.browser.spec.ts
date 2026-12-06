import { afterEach, describe, expect, it } from "vitest";

import "./popover-element";
import type { PopoverElement } from "./popover-element";

/** Placement through CSS anchor positioning, where the engine has it. */
describe.skipIf(!CSS.supports("anchor-name: --a"))("<tp-popover> placement", () => {
  const open = async (position: string) => {
    document.body.innerHTML = `
      <div style="padding: 100px">
        <button id="anchor" style="inline-size: 120px; block-size: 40px">Anchor</button>
        <tp-popover target="#anchor" position="${position}" style="margin: 0; padding: 0; border: 0; position-try-fallbacks: none">
          <div style="inline-size: 60px; block-size: 20px"></div>
        </tp-popover>
      </div>
    `;

    const popover = document.querySelector("tp-popover") as PopoverElement;
    await popover.updateComplete;
    popover.showPopover();

    return {
      anchor: document.getElementById("anchor")!.getBoundingClientRect(),
      popover: popover.getBoundingClientRect(),
    };
  };

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("sits centered above the anchor by default", async () => {
    const { anchor, popover } = await open("center to center / bottom to top");
    expect(popover.bottom).toBeCloseTo(anchor.top, 0);
    expect(popover.left + popover.width / 2).toBeCloseTo(anchor.left + anchor.width / 2, 0);
  });

  it("aligns its start edge below the anchor", async () => {
    const { anchor, popover } = await open("start to start / top to bottom");
    expect(popover.top).toBeCloseTo(anchor.bottom, 0);
    expect(popover.left).toBeCloseTo(anchor.left, 0);
  });

  it("exposes the anchor's width as --tp-popover-anchor-width", async () => {
    document.body.innerHTML = `
      <button id="anchor" style="inline-size: 120px; block-size: 40px">Anchor</button>
      <tp-popover target="#anchor" position="start to start / top to bottom"
        style="margin: 0; padding: 0; border: 0; min-inline-size: var(--tp-popover-anchor-width)">x</tp-popover>
    `;

    const popover = document.querySelector("tp-popover") as PopoverElement;
    await popover.updateComplete;
    popover.showPopover();

    expect(popover.getBoundingClientRect().width).toBeCloseTo(120, 0);
  });

  it("centers on the anchor's middle", async () => {
    const { anchor, popover } = await open("end to start / middle to middle");
    expect(popover.right).toBeCloseTo(anchor.left, 0);
    expect(popover.top + popover.height / 2).toBeCloseTo(anchor.top + anchor.height / 2, 0);
  });
});
