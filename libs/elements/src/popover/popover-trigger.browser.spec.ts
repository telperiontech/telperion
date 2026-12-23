import { afterEach, describe, expect, it } from "vitest";

import "./popover-element";

const AFTER_HIDE_DELAY = 200;
const later = (): Promise<void> => new Promise(resolve => setTimeout(resolve, AFTER_HIDE_DELAY));
const setup = async (attributes: string): Promise<{ anchor: HTMLElement; outside: HTMLElement; inside: HTMLElement; popover: HTMLElement; open: () => boolean }> => {
  document.body.innerHTML = `
    <button id="anchor">x</button><p id="outside">outside</p>
    <tp-popover target="#anchor" ${attributes}><span id="inside">inside</span></tp-popover>
  `;

  const popover = document.querySelector("tp-popover")!;
  await popover.updateComplete;

  return {
    anchor: document.getElementById("anchor")!,
    outside: document.getElementById("outside")!,
    inside: document.getElementById("inside")!,
    popover,
    open: () => popover.matches(":popover-open"),
  };
};
/**
 * The events of a press on `target`, in the order browsers send them. Scripted events do not make the
 * browser close an open `auto` popover pressed outside of, so this does it, on `pointerup` as browsers do.
 */
const press = (target: HTMLElement, popover: HTMLElement, pointerType: "mouse" | "touch"): void => {
  const pointer = (type: string, bubbles = true): boolean => target.dispatchEvent(new PointerEvent(type, { pointerType, bubbles, composed: true }));
  const touch = pointerType === "touch";

  if (touch) pointer("pointerenter", false);
  pointer("pointerdown");

  if (popover.popover === "auto" && !popover.contains(target) && popover.matches(":popover-open")) popover.hidePopover();
  pointer("pointerup");

  if (touch) pointer("pointerleave", false);
  target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, detail: 1 }));
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe.each(["auto", "manual"])("<tp-popover mode=%s> triggers", mode => {
  it.each(["mouse", "touch"] as const)("click: every other press of the %s closes it", async pointerType => {
    const { anchor, popover, open } = await setup(`mode="${mode}" trigger="click"`);
    const states = [1, 2, 3, 4].map(() => {
      press(anchor, popover, pointerType);

      return open();
    });

    expect(states).toEqual([true, false, true, false]);
  });

  it("click: goes by the current state without a pointer", async () => {
    const { anchor, popover, open } = await setup(`mode="${mode}" trigger="click"`);

    press(anchor, popover, "mouse");
    anchor.click();
    expect(open()).toBe(false);

    popover.togglePopover(true);
    anchor.click();
    expect(open()).toBe(false);
  });

  it("hover: a tap toggles it, and it stays open after the finger left", async () => {
    const { anchor, popover, open } = await setup(`mode="${mode}" trigger="hover"`);
    const states: boolean[] = [];

    for (let tap = 0; tap < 3; tap++) {
      press(anchor, popover, "touch");
      await later();
      states.push(open());
    }

    expect(states).toEqual([true, false, true]);
  });

  it("hover: a tap inside keeps it open, one elsewhere closes it", async () => {
    const { anchor, inside, outside, popover, open } = await setup(`mode="${mode}" trigger="hover"`);

    press(anchor, popover, "touch");
    anchor.focus();
    anchor.blur();
    press(inside, popover, "touch");
    await later();
    expect(open()).toBe(true);

    press(outside, popover, "touch");
    expect(open()).toBe(false);
  });

  it("hover: the mouse opens it, a click changes nothing by itself, leaving closes it", async () => {
    const { anchor, open } = await setup(`mode="${mode}" trigger="hover"`);
    const mouse = (type: string): boolean => anchor.dispatchEvent(new PointerEvent(type, { pointerType: "mouse" }));

    mouse("pointerenter");
    expect(open()).toBe(true);

    anchor.click();
    expect(open()).toBe(true);

    mouse("pointerleave");
    expect(open()).toBe(true);
    await later();
    expect(open()).toBe(false);
  });

  it("hover: the focus opens it, and closes it when it leaves", async () => {
    const { anchor, open } = await setup(`mode="${mode}" trigger="hover"`);

    anchor.focus();
    expect(open()).toBe(true);

    anchor.blur();
    await later();
    expect(open()).toBe(false);
  });
});
