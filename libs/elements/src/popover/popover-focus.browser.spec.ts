import { afterEach, describe, expect, it } from "vitest";

import "./popover-element";

import type { PopoverElement } from "./popover-element";

describe("<tp-popover focus-on-open>", () => {
  const setup = async (content: string, attrs = "focus-on-open"): Promise<PopoverElement> => {
    document.body.innerHTML = `<button id="anchor">Open</button><tp-popover target="#anchor" ${attrs}>${content}</tp-popover>`;

    const pop = document.querySelector("tp-popover") as PopoverElement;
    await pop.updateComplete;

    return pop;
  };
  /** Opens the popover from its anchor and waits for the `toggle` event, where the focus moves. */
  const open = async (pop: PopoverElement): Promise<void> => {
    const toggled = new Promise(resolve => pop.addEventListener("toggle", resolve, { once: true }));
    const anchor = document.getElementById("anchor")!;
    anchor.focus();
    anchor.click();
    await toggled;
  };
  const focusedId = (): string | undefined => document.activeElement?.id;

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("reflects focus-on-open", async () => {
    const pop = await setup("", "");
    expect(pop.focusOnOpen).toBe(false);

    pop.focusOnOpen = true;
    await pop.updateComplete;
    expect(pop.hasAttribute("focus-on-open")).toBe(true);
  });

  it("focuses the first [autofocus] element on open", async () => {
    const pop = await setup(`<button id="first">First</button><input id="marked" autofocus>`);

    await open(pop);

    expect(focusedId()).toBe("marked");
  });

  it("focuses a marked element with tabindex=-1", async () => {
    const pop = await setup(`<button id="first">First</button><div id="marked" tabindex="-1" autofocus>Box</div>`);

    await open(pop);

    expect(focusedId()).toBe("marked");
  });

  it("falls back to the first focusable element, skipping disabled, hidden and tabindex=-1 ones", async () => {
    const pop = await setup(
      `<p>Text</p>
       <button id="disabled" disabled>Disabled</button>
       <input id="hidden" hidden>
       <a id="no-href">No href</a>
       <span id="removed" tabindex="-1">Out of the tab order</span>
       <input id="field">
       <button id="last">Last</button>`,
    );

    await open(pop);

    expect(focusedId()).toBe("field");
  });

  it("leaves the focus on the anchor without focus-on-open", async () => {
    const pop = await setup(`<input id="field">`, "");

    await open(pop);

    expect(focusedId()).toBe("anchor");
  });

  it("leaves the focus where it is when nothing inside can take it", async () => {
    const pop = await setup(`<p>Only text</p>`);

    await open(pop);

    expect(focusedId()).toBe("anchor");
  });

  it("returns the focus to the anchor when it hides", async () => {
    const pop = await setup(`<input id="field">`);

    await open(pop);
    expect(focusedId()).toBe("field");

    pop.hidePopover();

    expect(focusedId()).toBe("anchor");
  });
});
