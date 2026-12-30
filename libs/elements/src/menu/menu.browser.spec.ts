import { userEvent } from "@vitest/browser/context";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byId, click, focused, isOpen, menuOf, page, press, settled, wait } from "../../testing/menu";
import "../button";
import "./index";

const MENU = `
  <button id="more">More</button>
  <input id="after" />
  <tp-menu id="menu" target="#more">
    <p>ann@example.com</p>
    <a id="open" href="#opened">Open</a>
    <button id="copy">Copy</button>
    <hr />
    <button id="archive" disabled>Archive</button>
    <div id="move" role="menuitem">Move</div>
    <tp-button id="mail">Mail</tp-button>
    <button id="delete" aria-disabled="true">Delete</button>
  </tp-menu>
`;

afterEach(() => {
  document.body.innerHTML = "";
});

describe("<tp-menu> from a button", () => {
  it("tells assistive technology what the button does", async () => {
    await page(MENU);
    const state = (): (string | null)[] => ["aria-haspopup", "aria-expanded", "aria-controls"].map(name => byId("more").getAttribute(name));

    expect(state()).toEqual(["menu", "false", "menu"]);
    expect(menuOf().getAttribute("role")).toBe("menu");
    await click(byId("more"));
    expect(state()).toEqual(["menu", "true", "menu"]);
    expect(menuOf().getAttribute("aria-labelledby")).toBe("more");
    await press("{Escape}");
    expect(state()).toEqual(["menu", "false", "menu"]);
  });

  it("keeps a name of its own", async () => {
    await page(MENU.replace('target="#more"', 'target="#more" aria-label="More for A-1"'));
    await click(byId("more"));
    expect(menuOf().hasAttribute("aria-labelledby")).toBe(false);
  });

  it("opens on the first item with a click, and closes with the next one", async () => {
    await page(MENU);
    await click(byId("more"));
    expect([isOpen(), focused()]).toEqual([true, "open"]);
    await click(byId("more"));
    expect(isOpen()).toBe(false);
    await click(byId("more"));
    expect(isOpen()).toBe(true);
  });

  it.each([["{Enter}", "open"], ["[Space]", "open"], ["{ArrowDown}", "open"], ["{ArrowUp}", "delete"]])("opens with %s on %s", async (key, item) => {
    await page(MENU);
    byId("more").focus();
    await press(key);
    expect([isOpen(), focused()]).toEqual([true, item]);
  });

  it("follows `open`", async () => {
    await page(MENU);
    menuOf().open = true;
    await settled();
    expect([isOpen(), focused(), byId("more").getAttribute("aria-expanded")]).toEqual([true, "open", "true"]);
    menuOf().open = false;
    await settled();
    expect(isOpen()).toBe(false);
  });

  it("takes the first button of its parent without a target", async () => {
    await page('<div id="wrap"><span id="text">x</span><button id="more">More</button><tp-menu id="menu"><button id="a">A</button></tp-menu></div>');
    expect(byId("wrap").hasAttribute("aria-haspopup")).toBe(false);
    await click(byId("text"));
    expect(isOpen()).toBe(false);
    await click(byId("more"));
    expect([isOpen(), focused()]).toEqual([true, "a"]);
  });

  it("opens from a <tp-button>, and from an element set in code", async () => {
    await page('<tp-button id="one">One</tp-button><button id="two">Two</button><tp-menu id="menu" target="#one"><button id="a">A</button></tp-menu>');
    await click(byId("one"));
    expect(focused()).toBe("a");
    await press("{Escape}");
    expect(focused()).toBe("one");

    menuOf().anchor = byId("two");
    await settled();
    expect(byId("one").hasAttribute("aria-expanded")).toBe(false);
    await click(byId("two"));
    expect(focused()).toBe("a");
  });

  it("does not open from a disabled button", async () => {
    await page('<button id="more" aria-disabled="true">More</button><tp-menu id="menu" target="#more"><button>A</button></tp-menu>');
    byId("more").click();
    await settled();
    expect(isOpen()).toBe(false);
  });

  it("stays closed when tp-menu-open is cancelled", async () => {
    await page(MENU);
    menuOf().addEventListener("tp-menu-open", event => event.preventDefault());
    await click(byId("more"));
    menuOf().open = true;
    await settled();
    expect([isOpen(), menuOf().open, byId("more").getAttribute("aria-expanded")]).toEqual([false, false, "false"]);
  });
});

describe("<tp-menu> keys", () => {
  it("moves over what can be reached, around the ends", async () => {
    await page(MENU);
    await click(byId("more"));
    const seen: string[] = [];

    for (const key of ["{ArrowDown}", "{ArrowDown}", "{ArrowDown}", "{ArrowDown}", "{ArrowDown}", "{ArrowUp}", "{Home}", "{End}"]) {
      await press(key);
      seen.push(focused());
    }

    expect(seen).toEqual(["copy", "move", "mail", "delete", "open", "delete", "open", "delete"]);
  });

  it("finds an item by its letters", async () => {
    await page(MENU);
    await click(byId("more"));
    await press("m");
    expect(focused()).toBe("move");
    await wait(550);
    await userEvent.keyboard("ma");
    expect(focused()).toBe("mail");
  });

  it.each(["{Enter}", "[Space]"])("%s clicks an item once and gives the focus back", async key => {
    await page(MENU);
    const clicks = vi.fn();
    menuOf().addEventListener("click", event => clicks((event.target as Element).id));

    for (const item of ["copy", "move", "mail"]) {
      await click(byId("more"));
      byId(item).focus();
      await press(key);
      expect([item, isOpen(), focused()]).toEqual([item, false, "more"]);
    }

    expect(clicks.mock.calls).toEqual([["copy"], ["move"], ["mail"]]);
  });

  it("follows a link, also that of a <tp-button>", async () => {
    await page(`${MENU}<tp-menu id="other" target="#after"><tp-button id="linked" href="#linked">Linked</tp-button></tp-menu>`);
    await click(byId("more"));
    await press("{Enter}");
    expect(location.hash).toBe("#opened");

    await click(byId("after"));
    expect(focused()).toBe("linked");
    expect(byId("linked").shadowRoot?.querySelector("a")?.getAttribute("role")).toBe("menuitem");
    await press("{Enter}");
    expect([location.hash, isOpen("other")]).toEqual(["#linked", false]);
  });

  it("does nothing for an item with aria-disabled", async () => {
    await page(MENU);
    const clicked = vi.fn();
    byId("delete").addEventListener("click", clicked);
    await click(byId("more"));
    await press("{End}{Enter}");
    expect([isOpen(), clicked.mock.calls.length]).toEqual([true, 0]);
  });

  it("Tab closes it and moves on from the button", async () => {
    await page(MENU);
    await click(byId("more"));
    await press("{Tab}");
    expect([isOpen(), focused()]).toEqual([false, "after"]);
  });
});

describe("<tp-menu> closing", () => {
  it("closes with a press elsewhere, which keeps the focus it takes", async () => {
    await page(MENU);
    menuOf().style.marginBlockStart = "4rem";
    await click(byId("more"));
    await click(byId("after"));
    expect([isOpen(), focused()]).toEqual([false, "after"]);
  });

  it("closes when the focus goes elsewhere", async () => {
    await page(MENU);
    await click(byId("more"));
    byId("after").focus();
    await settled();
    expect([isOpen(), focused()]).toEqual([false, "after"]);
  });

  it("stays open for checkboxes and items to use again, except with Enter on a checkbox", async () => {
    await page(`
      <button id="more">More</button>
      <tp-menu id="menu" target="#more">
        <button id="box" role="menuitemcheckbox" aria-checked="false">Box</button>
        <button id="wider" data-keep-open>Wider</button>
        <button id="radio" role="menuitemradio" aria-checked="false">Radio</button>
      </tp-menu>
    `);
    await click(byId("more"));
    await click(byId("box"));
    await press("[Space]");
    await click(byId("wider"));
    await press("{Enter}");
    expect(isOpen()).toBe(true);
    byId("box").focus();
    await press("{Enter}");
    expect(isOpen()).toBe(false);
    await click(byId("more"));
    await click(byId("radio"));
    expect(isOpen()).toBe(false);
  });

  it("is closed before the listeners of the item run, so a dialog gives the focus back to the button", async () => {
    await page(`${MENU}<dialog id="dialog"><button id="ok">OK</button></dialog>`);
    const dialog = byId<HTMLDialogElement>("dialog");
    byId("copy").addEventListener("click", () => dialog.showModal());
    await click(byId("more"));
    await click(byId("copy"));
    expect([isOpen(), focused()]).toEqual([false, "ok"]);
    dialog.close();
    expect(focused()).toBe("more");
  });

  it("does not close the dialog it is in with Escape", async () => {
    await page(`<dialog id="dialog">${MENU}</dialog>`);
    byId<HTMLDialogElement>("dialog").showModal();
    await click(byId("more"));
    await press("{Escape}");
    expect([isOpen(), byId<HTMLDialogElement>("dialog").open]).toEqual([false, true]);
  });
});

describe("<tp-menu> content", () => {
  it("does not submit the form it is in", async () => {
    await page(`<form id="form">${MENU}</form>`);
    const submitted = vi.fn((event: Event) => event.preventDefault());
    byId("form").addEventListener("submit", submitted);
    await click(byId("more").parentElement!.querySelector("#more")!);
    submitted.mockClear();
    await click(byId("copy"));
    expect(submitted).not.toHaveBeenCalled();
  });

  it("leaves the content alone until it opens", async () => {
    await page(MENU);
    expect(byId("copy").hasAttribute("role")).toBe(false);
    await click(byId("more"));
    expect([byId("copy").getAttribute("role"), byId("open").getAttribute("role")]).toEqual(["menuitem", "menuitem"]);
  });

  it("holds the focus until the first item comes", async () => {
    await page('<button id="more">More</button><tp-menu id="menu" target="#more"><p>Loading…</p></tp-menu>');
    await click(byId("more"));
    expect(focused()).toBe("menu");
    menuOf().innerHTML = '<button id="a">A</button><button id="b">B</button>';
    await settled();
    expect(focused()).toBe("a");
    menuOf().insertAdjacentHTML("afterbegin", '<button id="zero">Zero</button>');
    await settled();
    expect([focused(), byId("zero").getAttribute("role")]).toEqual(["a", "menuitem"]);
  });

  it("gives the focus of an item that goes to the one in its place", async () => {
    await page(MENU);
    await click(byId("more"));
    byId("copy").focus();
    byId("copy").remove();
    await settled();
    expect(focused()).toBe("move");
    byId("delete").focus();
    byId("delete").remove();
    await settled();
    expect(focused()).toBe("mail");
  });

  it("keeps one highlight: the focus follows the mouse", async () => {
    await page(MENU);
    await click(byId("more"));
    await userEvent.hover(byId("move"));
    expect(focused()).toBe("move");
  });
});
