import { afterEach, describe, expect, it } from "vitest";

import "../popover";
import "./button.element";

import type { ButtonElement } from "./button.element";

const nextTask = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 20));
/**
 * What a press of the pointer on `button` does. Scripted events do not make the browser close an `auto`
 * popover pressed outside of, so this does it, between `pointerdown` and `click`; a native invoker is exempt.
 */
const press = (button: HTMLElement, popover: HTMLElement): void => {
  button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));

  if (popover.popover === "auto" && button.localName !== "button" && !popover.contains(button) && popover.matches(":popover-open")) popover.hidePopover();

  button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, detail: 1 }));
};

/** Every case runs on a native `<button>` too, which is the behaviour `<tp-button>` has to have. */
describe.each(["button", "tp-button"])("popovertarget on <%s>", tag => {
  const setup = async (attributes = "", popover = "auto"): Promise<{ button: ButtonElement; popover: HTMLElement; open: () => boolean }> => {
    document.body.innerHTML = `
      <form><${tag} id="button" type="button" popovertarget="popover" ${attributes}>Menu</${tag}></form>
      <div id="popover" popover="${popover}" style="inset: 200px auto auto 200px"><input id="field" /></div>
    `;

    const button = document.getElementById("button") as ButtonElement;
    const target = document.getElementById("popover")!;
    await button.updateComplete;

    return { button, popover: target, open: () => target.matches(":popover-open") };
  };

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it.each(["auto", "manual"])("toggles a popover=%s with the pointer", async mode => {
    const { button, popover, open } = await setup("", mode);
    const states: boolean[] = [];

    for (let count = 0; count < 4; count++) {
      press(button, popover);
      states.push(open());
    }

    expect(states).toEqual([true, false, true, false]);
  });

  it("toggles without the pointer after a press opened it", async () => {
    const { button, popover, open } = await setup();

    press(button, popover);
    button.click();
    expect(open()).toBe(false);

    button.click();
    expect(open()).toBe(true);
  });

  it("toggles with click(), in the same task", async () => {
    const { button, open } = await setup();

    button.click();
    expect(open()).toBe(true);

    button.click();
    expect(open()).toBe(false);
  });

  it.each([["show", true], ["SHOW", true], ["hide", false]])("popovertargetaction=%s leaves it open: %s", async (action, expected) => {
    const { button, popover, open } = await setup(`popovertargetaction="${action}"`);

    button.click();
    expect(open()).toBe(expected);

    if (!open()) popover.showPopover();
    press(button, popover);
    expect(open()).toBe(expected);
  });

  it("does nothing when the click is cancelled or the button is disabled", async () => {
    const { button, open } = await setup();

    button.addEventListener("click", event => event.preventDefault(), { once: true });
    button.click();
    await nextTask();
    expect(open()).toBe(false);

    button.disabled = true;
    button.click();
    await nextTask();
    expect(open()).toBe(false);
  });

  it.each(["submit", "reset"] as const)("acts on the form only with type=%s", async type => {
    const { button, open } = await setup();
    button.form!.addEventListener("submit", event => event.preventDefault());

    button.type = type;
    button.click();
    expect(open()).toBe(false);
  });

  it("ignores a missing target and one that is not a popover", async () => {
    const { button, popover } = await setup();

    popover.removeAttribute("popover");
    expect(() => button.click()).not.toThrow();

    popover.remove();
    expect(() => button.click()).not.toThrow();
  });

  it("takes the popover as an element", async () => {
    const { button, popover, open } = await setup();

    popover.removeAttribute("id");
    expect(button.popoverTargetElement).toBeNull();

    button.popoverTargetElement = popover;
    expect(button.popoverTargetElement).toBe(popover);
    button.click();
    expect(open()).toBe(true);

    button.popoverTargetElement = null;
    expect(button.popoverTargetElement).toBeNull();
  });

  it("keeps the popover it is in open", async () => {
    const { button, popover, open } = await setup();
    const outer = document.createElement("div");
    outer.popover = "auto";
    document.body.append(outer);
    outer.append(button);
    await button.updateComplete;
    outer.showPopover();

    button.click();

    expect([outer.matches(":popover-open"), open()]).toEqual([true, true]);
    expect(popover.contains(button)).toBe(false);
  });
});

describe("<tp-button popovertarget>", () => {
  const expanded = (button: ButtonElement): string | null => button["popoverInvoker"].ariaExpanded;

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("follows the popover with aria-expanded, whoever opens it and however late it is added", async () => {
    document.body.innerHTML = `<tp-button popovertarget="late">Menu</tp-button>`;

    const button = document.querySelector("tp-button")!;
    let updates = 0;
    await button.updateComplete;
    button.addController({ hostUpdated: () => updates++ });
    expect(expanded(button)).toBeNull();

    document.body.insertAdjacentHTML("beforeend", `<div id="late" popover>Late</div>`);

    const popover = document.getElementById("late")!;
    popover.showPopover();
    await nextTask();
    expect([expanded(button), updates]).toEqual(["true", 1]);

    popover.hidePopover();
    await nextTask();
    expect([expanded(button), updates]).toEqual(["false", 2]);
  });

  it("does not apply to a link", async () => {
    document.body.innerHTML = `<tp-button href="#x" popovertarget="p">Menu</tp-button><div id="p" popover></div>`;

    const button = document.querySelector("tp-button")!;
    await button.updateComplete;

    button.click();

    expect(document.getElementById("p")!.matches(":popover-open")).toBe(false);
  });

  it("opens and closes a <tp-popover> anchored to it", async () => {
    document.body.innerHTML = `
      <tp-button id="b" popovertarget="p">Menu</tp-button>
      <tp-popover id="p" target="#b" trigger="manual">Items</tp-popover>
    `;

    const button = document.querySelector("tp-button")!;
    await button.updateComplete;

    const popover = document.getElementById("p")!;
    const states: boolean[] = [];

    for (let count = 0; count < 3; count++) {
      press(button, popover);
      states.push(popover.matches(":popover-open"));
    }

    expect(states).toEqual([true, false, true]);
  });
});
