import { afterEach, describe, expect, it } from "vitest";

import "./drag-element";
import "./dropzone-element";
import type { DragElement } from "./drag-element";
import type { DropZoneElement } from "./dropzone-element";
import { ACCEPT_DROP_PROP } from "./private-props";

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

  /** Resolves with true when `tp-drag-end` fires within `ms`, with false otherwise */
  const ends = (element: DragElement, ms = 1000) => new Promise<boolean>(resolve => {
    element.addEventListener("tp-drag-end", () => resolve(true), { once: true });
    setTimeout(() => resolve(false), ms);
  });

  it("ends a drag released where it started, though nothing animates", async () => {
    const element = await mount();
    const { left, top } = element.getBoundingClientRect();

    await start(element);
    element.dispatchEvent(drag("drag", left + 10, top + 10));

    const ended = ends(element);

    element.dispatchEvent(drag("dragend", left + 10, top + 10));

    expect(await ended).toBe(true);
    expect(element.dragging).toBe(false);
    expect(element.style.pointerEvents).toBe("");
  });

  it("ends after its release transition, not after one of its content", async () => {
    const element = await mount("transition-duration: .3s");
    element.innerHTML = `<span style="display: inline-block; transition: opacity .05s">Card</span>`;

    const { left, top } = element.getBoundingClientRect();

    await start(element);
    element.dispatchEvent(drag("drag", left + 60, top + 60));

    const ended = ends(element, 2000);
    const released = performance.now();

    element.dispatchEvent(drag("dragend", left + 60, top + 60));
    (element.firstElementChild as HTMLElement).style.opacity = "0.5";

    expect(await ended).toBe(true);
    expect(performance.now() - released).toBeGreaterThan(250);
  });

  it("goes back where it started when a drop is accepted without a rectangle", async () => {
    const element = await mount();
    const zone = document.createElement("tp-dropzone") as DropZoneElement;
    const start_ = element.getBoundingClientRect();

    document.body.append(zone);
    await start(element);
    element.dispatchEvent(drag("drag", start_.left + 60, start_.top + 60));
    element[ACCEPT_DROP_PROP](new WeakRef(zone));

    expect(element.style.getPropertyValue("--tp-drag-target-left")).toBe(`${start_.left}px`);
    expect(element.style.getPropertyValue("--tp-drag-target-top")).toBe(`${start_.top}px`);

    const ended = ends(element);

    element.dispatchEvent(drag("dragend", start_.left + 60, start_.top + 60));

    expect(await ended).toBe(true);
  });

  it("follows the pointer of the latest dragover when it is ahead of the last drag", async () => {
    const element = await mount();
    const before = element.getBoundingClientRect();

    await start(element);
    element.dispatchEvent(drag("drag", before.left + 10 + 5, before.top + 10 + 5));
    document.body.dispatchEvent(drag("dragover", before.left + 10 + 20, before.top + 10 + 30));

    expect(element.getBoundingClientRect().left).toBeCloseTo(before.left + 20, 0);
    expect(element.getBoundingClientRect().top).toBeCloseTo(before.top + 30, 0);
  });

  it("stays where it is on a drag at (0, 0)", async () => {
    const element = await mount();
    const before = element.getBoundingClientRect();

    await start(element);
    element.dispatchEvent(drag("drag", before.left + 10 + 5, before.top + 10 + 5));
    element.dispatchEvent(drag("drag", 0, 0));

    expect(element.getBoundingClientRect().left).toBeCloseTo(before.left + 5, 0);
    expect(element.getBoundingClientRect().top).toBeCloseTo(before.top + 5, 0);
  });
});
