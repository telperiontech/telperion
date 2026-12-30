import { page as viewport, userEvent } from "@vitest/browser/context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byId, click, focused, isOpen, menuOf, page, press, settled, wait } from "../../testing/menu";
import "./index";

const MENU = (style = "", attributes = "") => `
  <style>tp-menu > button { display: block; width: 100% }</style>
  <div ${attributes}><button id="more" style="${style}">More</button>
  <tp-menu id="menu" target="#more" style="margin: 0; width: 180px; padding: 0; border: 0">
    <button id="open">Open</button>
    <button id="move">Move to</button>
    <tp-menu id="sub" target="#move" style="margin: 0; width: 180px">
      <button id="todo">To do</button>
      <button id="done">Done</button>
    </tp-menu>
    <button id="delete">Delete</button>
  </tp-menu></div>
`;
const open = (): boolean[] => [isOpen(), isOpen("sub")];
/** A tap as a phone sends it. */
const tap = async (element: Element): Promise<void> => {
  element.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true, composed: true }));
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, detail: 1 }));
  await settled();
};
/** The mouse passes over an element, quicker than a driven browser moves it. */
const pass = (element: Element): boolean => element.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", bubbles: true, composed: true }));

beforeEach(() => viewport.viewport(800, 600));
afterEach(() => {
  document.body.innerHTML = "";
});

describe("<tp-menu> in a <tp-menu>", () => {
  it("goes in with the right arrow and out with the left one or Escape", async () => {
    await page(MENU());
    await click(byId("more"));
    await press("{ArrowDown}");
    expect([focused(), byId("move").getAttribute("aria-haspopup"), byId("move").getAttribute("aria-expanded")]).toEqual(["move", "menu", "false"]);
    await press("{ArrowRight}");
    expect([open(), focused(), byId("move").getAttribute("aria-expanded")]).toEqual([[true, true], "todo", "true"]);
    await press("{ArrowDown}{ArrowDown}{ArrowLeft}");
    expect([open(), focused()]).toEqual([[true, false], "move"]);
    await press("{Enter}{Escape}");
    expect([open(), focused()]).toEqual([[true, false], "move"]);
    await press("{ArrowDown}");
    expect(focused()).toBe("delete");
  });

  it("swaps the arrows in right-to-left text", async () => {
    await page(MENU("", 'dir="rtl"'));
    await click(byId("more"));
    await press("{ArrowDown}{ArrowLeft}");
    expect([open(), focused()]).toEqual([[true, true], "todo"]);
    expect(Math.round(menuOf("sub").getBoundingClientRect().right)).toBe(Math.round(byId("move").getBoundingClientRect().left));
    await press("{ArrowRight}");
    expect(open()).toEqual([true, false]);
  });

  it("closes all with a choice", async () => {
    await page(MENU());
    const chosen = vi.fn();
    byId("done").addEventListener("click", chosen);
    await click(byId("more"));
    await click(byId("move"));
    await click(byId("done"));
    expect([open(), focused(), chosen.mock.calls.length]).toEqual([[false, false], "more", 1]);
  });

  it("opens beside its item under the mouse, and closes a moment after it is on another one", async () => {
    await page(MENU());
    await click(byId("more"));
    await userEvent.hover(byId("move"));
    expect(open()).toEqual([true, false]);
    await wait(200);
    expect([open(), focused()]).toEqual([[true, true], "move"]);
    expect(Math.round(menuOf("sub").getBoundingClientRect().left)).toBe(Math.round(byId("move").getBoundingClientRect().right));

    pass(byId("delete"));
    pass(byId("done"));
    await wait(350);
    expect([open(), focused()]).toEqual([[true, true], "done"]);

    await userEvent.hover(byId("delete"));
    await wait(350);
    expect(open()).toEqual([true, false]);
  });

  it("stays open when its item is clicked while the mouse has opened it", async () => {
    await page(MENU());
    await click(byId("more"));
    await userEvent.hover(byId("move"));
    await wait(200);
    await click(byId("move"));
    expect([open(), focused()]).toEqual([[true, true], "todo"]);
  });

  it("closes both with a press elsewhere", async () => {
    await page(`${MENU()}<p id="outside" style="margin-top: 300px">outside</p>`);
    await click(byId("more"));
    await click(byId("move"));
    await click(byId("outside"));
    expect(open()).toEqual([false, false]);
  });

  it("overlaps its parent on a phone, where a tap on what shows of it only closes the submenu", async () => {
    await viewport.viewport(300, 500);
    await page(MENU());
    const deleted = vi.fn();
    byId("delete").addEventListener("click", deleted);
    await tap(byId("more"));
    await tap(byId("move"));
    const [parent, sub] = [menuOf(), menuOf("sub")].map(menu => menu.getBoundingClientRect());

    expect(open()).toEqual([true, true]);
    expect(Math.round(sub!.right)).toBe(300);
    expect(sub!.left - parent!.left).toBeGreaterThan(40);
    await tap(byId("delete"));
    expect([open(), deleted.mock.calls.length]).toEqual([[true, false], 0]);
    await tap(byId("move"));
    expect(open()).toEqual([true, true]);
    await tap(byId("move"));
    expect(open()).toEqual([true, false]);
  });
});

describe("<tp-menu> on the screen", () => {
  const button = "position: fixed; right: 4px; bottom: 4px";

  it("goes to the other side of its button, and of itself, where there is no room", async () => {
    await page(MENU(button));
    await click(byId("more"));
    const box = menuOf().getBoundingClientRect();

    expect(Math.round(box.bottom)).toBe(Math.round(byId("more").getBoundingClientRect().top));
    expect(Math.round(box.right)).toBe(Math.round(byId("more").getBoundingClientRect().right));
    await click(byId("move"));
    expect(Math.round(menuOf("sub").getBoundingClientRect().right)).toBe(Math.round(byId("move").getBoundingClientRect().left));
  });

  it("is never taller than the screen, and scrolls to the focused item", async () => {
    await page(`<button id="more">More</button><tp-menu id="menu" target="#more">${Array.from({ length: 80 }, (_, i) => `<button id="i${i}" style="display: block">Item ${i}</button>`).join("")}</tp-menu>`);
    await click(byId("more"));
    await press("{End}");
    const box = menuOf().getBoundingClientRect();
    const last = byId("i79").getBoundingClientRect();

    expect([box.top >= 0, box.bottom <= innerHeight, last.bottom <= box.bottom]).toEqual([true, true, true]);
  });
});
