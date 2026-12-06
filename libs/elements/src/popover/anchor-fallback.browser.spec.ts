import { afterEach, describe, expect, it } from "vitest";

import "./popover-element";
import { AnchorFallbackController } from "./anchor-fallback";
import type { PopoverElement } from "./popover-element";

/**
 * The fallback for engines without CSS anchor positioning. The test engines have it, so the
 * controller is attached by hand and the fallback rule is applied inline (inline styles beat the
 * anchor() rules).
 */
describe("AnchorFallbackController", () => {
  const FALLBACK_STYLE = "inset: auto; top: var(--tp-popover-fallback-y, auto); left: var(--tp-popover-fallback-x, auto); translate: none";
  /** Waits until the ResizeObserver has reported and the loop has written the position */
  const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const open = async (position: string, anchorStyle = "") => {
    document.body.innerHTML = `
      <div style="padding: 10px 100px">
        <button id="anchor" style="inline-size: 120px; block-size: 40px; ${anchorStyle}">Anchor</button>
        <tp-popover target="#anchor" position="${position}" style="margin: 0; padding: 0; border: 0; ${FALLBACK_STYLE}">
          <div style="inline-size: 60px; block-size: 20px"></div>
        </tp-popover>
      </div>
    `;

    const popover = document.querySelector("tp-popover") as PopoverElement;
    await popover.updateComplete;
    new AnchorFallbackController(popover);
    popover.showPopover();
    await frames();

    return {
      popover,
      anchor: document.getElementById("anchor")!.getBoundingClientRect(),
      rect: popover.getBoundingClientRect(),
    };
  };

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("is needed only where the engine has no anchor positioning", () => {
    expect(AnchorFallbackController.needed).toBe(!CSS.supports("anchor-name: --a"));
  });

  it("places the popover centered above the anchor", async () => {
    const { anchor, rect } = await open("center to center / bottom to top", "position: fixed; top: 60px; left: 200px");

    expect(rect.bottom).toBeCloseTo(anchor.top, 0);
    expect(rect.left + rect.width / 2).toBeCloseTo(anchor.left + anchor.width / 2, 0);
  });

  it("places the start edge below the anchor", async () => {
    const { anchor, rect } = await open("start to start / top to bottom");

    expect(rect.top).toBeCloseTo(anchor.bottom, 0);
    expect(rect.left).toBeCloseTo(anchor.left, 0);
  });

  it("flips below when there is no room above", async () => {
    const { anchor, rect } = await open("center to center / bottom to top", "position: fixed; top: 0; left: 200px");

    expect(rect.top).toBeCloseTo(anchor.bottom, 0);
  });

  it("writes the anchor's width, which --tp-popover-anchor-width then holds", async () => {
    const { popover } = await open("start to start / top to bottom");
    const anchor = document.getElementById("anchor")!;

    expect(popover.style.getPropertyValue("--tp-popover-fallback-anchor-width")).toBe("120px");
    expect(getComputedStyle(popover).getPropertyValue("--tp-popover-anchor-width")).toBe("120px");

    anchor.style.inlineSize = "200px";
    await frames();
    expect(popover.style.getPropertyValue("--tp-popover-fallback-anchor-width")).toBe("200px");
  });

  it("follows the anchor while open and stops once closed", async () => {
    const { popover } = await open("start to start / top to bottom");
    const anchor = document.getElementById("anchor")!;

    anchor.style.blockSize = "80px";
    await frames();
    expect(popover.getBoundingClientRect().top).toBeCloseTo(anchor.getBoundingClientRect().bottom, 0);

    popover.hidePopover();

    const written = popover.style.getPropertyValue("--tp-popover-fallback-y");
    anchor.style.blockSize = "10px";
    await frames();
    expect(popover.style.getPropertyValue("--tp-popover-fallback-y")).toBe(written);
  });
});
