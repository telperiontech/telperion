import { afterEach, describe, expect, it } from "vitest";

import "./drag-element";
import type { DragElement } from "./drag-element";

/**
 * `<tp-drag>` driven by synthetic drag events: the element's own reaction to them (positioning, the
 * release), not the browser's native drag and drop.
 */
describe("tp-drag", () => {
  /** A drag event at (x, y) with a data transfer, as the browser sends it */
  const drag = (type: string, x: number, y: number) =>
    new DragEvent(type, { bubbles: true, composed: true, clientX: x, clientY: y, dataTransfer: new DataTransfer() });
  /** Waits until the element reacted: dragstart sets [dragging] a task later */
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  const mount = async (style = "") => {
    document.body.innerHTML = `
      <style>tp-drag { display: block; box-sizing: border-box; width: 80px; height: 40px; ${style} }</style>
      <div style="padding: 50px">
        <tp-drag name="card">Card</tp-drag>
      </div>
    `;

    const element = document.querySelector("tp-drag") as DragElement;
    await element.updateComplete;

    return element;
  };
  const start = async (element: DragElement) => {
    const { left, top } = element.getBoundingClientRect();

    element.dispatchEvent(drag("dragstart", left + 10, top + 10));
    await tick();
    await element.updateComplete;
  };

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("is fixed under the pointer while dragged, even when the page gives it a position of its own", async () => {
    const element = await mount("position: relative; left: 30px; top: 30px; z-index: 1");
    const before = element.getBoundingClientRect();

    await start(element);
    element.dispatchEvent(drag("drag", before.left + 10 + 5, before.top + 10 + 7));

    const style = getComputedStyle(element);

    expect(style.position).toBe("fixed");
    expect(style.zIndex).toBe("100");
    expect(element.getBoundingClientRect().left).toBeCloseTo(before.left + 5, 0);
    expect(element.getBoundingClientRect().top).toBeCloseTo(before.top + 7, 0);
  });

  it("takes its z-index while dragged from --tp-drag-z-index", async () => {
    const element = await mount("--tp-drag-z-index: 7");

    await start(element);

    expect(getComputedStyle(element).zIndex).toBe("7");
  });
});
