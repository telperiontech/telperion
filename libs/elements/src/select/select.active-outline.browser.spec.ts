import { afterEach, describe, expect, it } from "vitest";

import "./index";
import type { SelectElement } from "./select.element";
import type { OptionElement } from "./option.element";

/** Lets the debounced value assignment and the async popover `toggle` event run. */
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
const setup = async () => {
  document.body.innerHTML = `
    <tp-select aria-label="Fruit" value="banana">
      <tp-option value="apple">Apple</tp-option>
      <tp-option value="banana">Banana</tp-option>
      <tp-option value="cherry">Cherry</tp-option>
    </tp-select>`;

  const select = document.querySelector("tp-select") as SelectElement;
  await select.updateComplete;
  await settle();

  const combobox = select.shadowRoot!.querySelector<HTMLElement>("[role=combobox]")!;
  const option = (value: string) => select.querySelector<OptionElement>(`tp-option[value="${value}"]`)!;
  const update = async () => {
    await settle();
    await select.updateComplete;
  };

  return {
    select,
    combobox,
    option,
    /** Presses `key` on the combobox. */
    press: async (key: string) => {
      combobox.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true }));
      await update();
    },
    /** Opens the list the way a mouse does: a press, then a click on the combobox. */
    click: async () => {
      combobox.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
      combobox.click();
      await update();
    },
    /** Fires a pointer event of `type` on `target`. */
    pointer: async (target: Element, type: string, init: PointerEventInit = {}) => {
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, ...init }));
      await update();
    },
    active: () => (combobox.ariaActiveDescendantElement as OptionElement | null)?.value ?? null,
    /** The values of the options that show the active-option outline. */
    outlined: () => [...select.querySelectorAll("tp-option")]
      .filter(option => getComputedStyle(option).outlineStyle !== "none")
      .map(option => option.value),
    /** The values of the options marked as visibly active, by attribute and by custom state. */
    visible: () => [...select.querySelectorAll<OptionElement>("tp-option[data-active-visible]")]
      .filter(option => option.matches(":state(active-visible)"))
      .map(option => option.value),
  };
};

describe("<tp-select> active option outline", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows no outline when the list is opened by pointer, but keeps the active option", async () => {
    const { select, option, click, active, outlined, visible } = await setup();

    await click();

    expect(select.open).toBe(true);
    expect(active()).toBe("banana");
    expect(option("banana").hasAttribute("data-active")).toBe(true);
    expect(visible()).toEqual([]);
    expect(outlined()).toEqual([]);
  });

  for (const key of ["Enter", " ", "ArrowDown"]) {
    it(`outlines the active option when the list is opened with ${key === " " ? "Space" : key}`, async () => {
      const { press, active, outlined, visible } = await setup();

      await press(key);

      expect(active()).toBe("banana");
      expect(visible()).toEqual(["banana"]);
      expect(outlined()).toEqual(["banana"]);
    });
  }

  it("outlines the active option once the keyboard moves in a list opened by pointer", async () => {
    const { click, press, outlined } = await setup();
    await click();

    await press("ArrowDown");

    expect(outlined()).toEqual(["cherry"]);
  });

  it("outlines the active option on type-ahead in a list opened by pointer", async () => {
    const { click, press, outlined } = await setup();
    await click();

    await press("a");

    expect(outlined()).toEqual(["apple"]);
  });

  it("hides the outline when the pointer moves over the list", async () => {
    const { option, press, pointer, active, outlined } = await setup();
    await press("Enter");

    await pointer(option("apple"), "pointermove", { movementX: 4, movementY: 2 });

    expect(active()).toBe("banana");
    expect(outlined()).toEqual([]);
  });

  it("keeps the outline on a pointer move without movement (the list moving under a resting pointer)", async () => {
    const { option, press, pointer, outlined } = await setup();
    await press("Enter");

    await pointer(option("apple"), "pointermove");

    expect(outlined()).toEqual(["banana"]);
  });

  it("hides the outline when an option is pressed", async () => {
    const { select, option, press, pointer, outlined } = await setup();
    select.max = 3;
    await press("Enter");

    await pointer(option("apple"), "pointerdown");

    expect(outlined()).toEqual([]);
  });

  it("does not carry the outline over to the next opening", async () => {
    const { select, press, outlined } = await setup();
    await press("Enter");
    await press("Escape");

    select.showPopover();
    await settle();
    await select.updateComplete;

    expect(select.open).toBe(true);
    expect(outlined()).toEqual([]);
  });
});
