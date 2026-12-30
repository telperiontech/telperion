import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byId, click, focused, isOpen, menuOf, page, press, rightClick, settled } from "../../testing/menu";
import type { MenuOpenEvent } from "./index";
import "./index";

/** Whether the browser's own menu was left to open, per right click. */
const native: boolean[] = [];
const record = (event: Event): void => {
  native.push(!event.defaultPrevented);
  event.preventDefault();
};

const ROWS = `
  <ul style="margin: 0">
    <li class="row" id="first" data-title="Invoice"><span>Invoice</span> <button class="more" id="more-1">More</button></li>
    <li class="row" id="second" data-title="Notes" tabindex="0"><a id="link" href="#x">Notes</a> <input id="field" /> <button class="more" id="more-2">More</button></li>
  </ul>
  <p id="outside">outside</p>
  <tp-menu id="menu" context=".row" target=".more">
    <p id="name"><tp-menu-context-data id="data" name="title"></tp-menu-context-data></p>
    <button id="rename">Rename</button>
    <button id="delete">Delete <tp-menu-context-data name="title"></tp-menu-context-data></button>
  </tp-menu>
`;

beforeEach(() => {
  native.length = 0;
  window.addEventListener("contextmenu", record);
});
afterEach(() => {
  window.removeEventListener("contextmenu", record);
  document.body.innerHTML = "";
});

describe("<tp-menu context>", () => {
  it("opens at the pointer, on the first item, instead of the browser's menu", async () => {
    await page(ROWS);
    const { left, top } = byId("first").getBoundingClientRect();
    await rightClick(byId("first"), { position: { x: 20, y: 5 } });
    const box = menuOf().getBoundingClientRect();

    expect([isOpen(), focused(), native]).toEqual([true, "rename", [false]]);
    expect(Math.abs(box.left - left - 20)).toBeLessThan(2);
    expect(Math.abs(box.top - top - 5)).toBeLessThan(2);
  });

  it("says which row it is for, however it is opened", async () => {
    await page(ROWS);
    const opened: (string | undefined)[][] = [];
    menuOf().addEventListener("tp-menu-open", (event: MenuOpenEvent) => opened.push([event.context?.id, event.button?.id]));

    await rightClick(byId("second").firstElementChild!);
    expect([byId("data").textContent?.trim(), byId("second").hasAttribute("data-menu-open")]).toEqual(["Notes", true]);
    await press("{Escape}");
    expect(byId("second").hasAttribute("data-menu-open")).toBe(false);
    await click(byId("more-1"));
    expect([byId("data").textContent?.trim(), byId("delete").textContent?.trim()]).toEqual(["Invoice", "Delete Invoice"]);
    expect(menuOf().openContext?.id).toBe("first");
    expect(opened).toEqual([["second", undefined], ["first", "more-1"]]);
  });

  it("follows the data of the open row", async () => {
    await page(ROWS);
    await click(byId("more-1"));
    byId("first").dataset["title"] = "<b>Bill</b>";
    await settled();
    expect(byId("data").textContent?.trim()).toBe("<b>Bill</b>");
  });

  it("covers rows added later", async () => {
    await page(ROWS);
    byId("second").insertAdjacentHTML("afterend", '<li class="row" id="third" data-title="Plan">Plan <button class="more" id="more-3">More</button></li>');
    await click(byId("more-3"));
    expect([menuOf().openContext?.id, byId("more-3").getAttribute("aria-expanded")]).toEqual(["third", "true"]);
  });

  it("moves to another row with the next right click", async () => {
    await page(ROWS);
    menuOf().style.marginLeft = "12rem";
    await rightClick(byId("first"), { position: { x: 5, y: 5 } });
    await rightClick(byId("second"), { position: { x: 5, y: 5 } });
    expect([menuOf().openContext?.id, byId("first").hasAttribute("data-menu-open"), native]).toEqual(["second", false, [false, false]]);
  });

  it("opens below the focused element from the keyboard, and gives the focus back", async () => {
    await page(ROWS);
    byId("link").focus();
    byId("link").dispatchEvent(new KeyboardEvent("keydown", { key: "ContextMenu", bubbles: true }));
    byId("link").dispatchEvent(new PointerEvent("contextmenu", { bubbles: true, cancelable: true, composed: true }));
    await settled();
    expect([isOpen(), focused()]).toEqual([true, "rename"]);
    expect(Math.abs(menuOf().getBoundingClientRect().top - byId("link").getBoundingClientRect().bottom)).toBeLessThan(2);
    await press("{Escape}");
    expect(focused()).toBe("link");
  });

  it("leaves fields, selected text and Shift to the browser, and takes links", async () => {
    await page(ROWS);
    await rightClick(byId("field"));
    await rightClick(byId("first").firstElementChild!, { modifiers: ["Shift"] });
    getSelection()?.selectAllChildren(byId("first").firstElementChild!);
    await rightClick(byId("first").firstElementChild!);
    getSelection()?.removeAllRanges();
    await rightClick(byId("outside"));
    expect([isOpen(), native]).toEqual([false, [true, true, true, true]]);
    await rightClick(byId("link"));
    expect([isOpen(), native.at(-1)]).toEqual([true, false]);
  });

  it("leaves it to the browser when tp-menu-open is cancelled", async () => {
    await page(ROWS);
    menuOf().addEventListener("tp-menu-open", event => event.preventDefault());
    await rightClick(byId("first").firstElementChild!);
    expect([isOpen(), native]).toEqual([false, [true]]);
  });

  it("shows no menu on the menu", async () => {
    await page(ROWS);
    await click(byId("more-1"));
    await rightClick(byId("rename"));
    expect([isOpen(), native]).toEqual([true, [false]]);
  });

  it("closes when the page scrolls, unless it is at a button", async () => {
    await page(`${ROWS}<div style="height: 300vh"></div>`);
    await rightClick(byId("first").firstElementChild!);
    scrollTo(0, 20);
    await settled();
    expect(isOpen()).toBe(false);
    await click(byId("more-2"));
    scrollTo(0, 0);
    await settled();
    expect(isOpen()).toBe(true);
    expect(Math.abs(menuOf().getBoundingClientRect().top - byId("more-2").getBoundingClientRect().bottom)).toBeLessThan(2);
  });

  it("opens the innermost of two, each from its parent only by right click", async () => {
    await page(`
      <div id="card"><button id="plain">Plain</button><p id="row">row<tp-menu id="inner" context><button>Inner</button></tp-menu></p>
      <tp-menu id="outer" context><button>Outer</button></tp-menu></div>
    `);
    await rightClick(byId("row"));
    expect([isOpen("inner"), isOpen("outer")]).toEqual([true, false]);
    await press("{Escape}");
    await rightClick(byId("plain"));
    expect([isOpen("inner"), isOpen("outer")]).toEqual([false, true]);
    await press("{Escape}");
    await click(byId("plain"));
    expect([isOpen("outer"), byId("plain").hasAttribute("aria-haspopup")]).toEqual([false, false]);
  });

  it("opens with a long press of a finger where the browser has no contextmenu for it", async () => {
    const supports = vi.spyOn(CSS, "supports").mockReturnValue(true);
    await page(ROWS);
    const row = byId("first");
    const finger = { pointerType: "touch", isPrimary: true, bubbles: true, composed: true, clientX: 30, clientY: 10, view: window };

    row.dispatchEvent(new PointerEvent("pointerdown", finger));
    await new Promise(resolve => setTimeout(resolve, 550));
    expect([isOpen(), menuOf().openContext?.id]).toEqual([true, "first"]);
    row.dispatchEvent(new PointerEvent("pointerup", finger));
    await settled();
    expect(isOpen()).toBe(true);
    supports.mockRestore();
  });
});
