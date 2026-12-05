import { afterEach, describe, expect, it } from "vitest";

import "./index";
import type { SelectElement } from "./select.element";
import type { OptionElement } from "./option.element";
import type { SelectChangeEvent } from "./select-change-event";

/** Lets the debounced value assignment and the async popover `toggle` event run. */
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));

const setup = async (attrs = "", options = `
  <tp-option value="apple">Apple</tp-option>
  <tp-option value="apricot">Apricot</tp-option>
  <tp-option value="banana">Banana</tp-option>
  <tp-option value="blueberry" disabled>Blueberry</tp-option>
  <tp-option value="cherry">Cherry</tp-option>
`) => {
  document.body.innerHTML = `<button id="before">before</button><tp-select aria-label="Fruit" ${attrs}>${options}</tp-select>`;
  const select = document.querySelector("tp-select") as SelectElement;
  await select.updateComplete;
  await settle();

  const combobox = select.shadowRoot!.querySelector<HTMLElement>("[role=combobox]")!;
  combobox.focus();

  const changes: SelectChangeEvent[] = [];
  select.addEventListener("change", event => changes.push(event as SelectChangeEvent));

  /** Presses `key` on the combobox; returns whether the select took it (prevented the default). */
  const press = async (key: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true, ...init });
    combobox.dispatchEvent(event);
    await settle();
    await select.updateComplete;
    return event.defaultPrevented;
  };

  return {
    select,
    combobox,
    changes,
    press,
    type: async (text: string) => {
      for (const char of text) await press(char);
    },
    active: () => (combobox.ariaActiveDescendantElement as OptionElement | null)?.value ?? null,
  };
};

describe("<tp-select> keyboard", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  describe("opening", () => {
    for (const [key, init] of [["Enter", {}], [" ", {}], ["ArrowDown", { altKey: true }], ["ArrowDown", {}]] as const) {
      it(`opens on ${init.altKey ? "Alt+" : ""}${key === " " ? "Space" : key}, on the first option when none is selected`, async () => {
        const { select, press, active } = await setup();

        expect(await press(key, init)).toBe(true);

        expect(select.open).toBe(true);
        expect(active()).toBe("apple");
      });
    }

    it("opens on the selected option", async () => {
      const { press, active } = await setup('value="banana"');

      await press("Enter");

      expect(active()).toBe("banana");
    });

    it("opens on the first or last option with Home / End", async () => {
      const { press, active } = await setup();

      await press("End");
      expect(active()).toBe("cherry");
    });

    it("does not open while disabled", async () => {
      const { select, press } = await setup("disabled");

      expect(await press("Enter")).toBe(false);
      expect(select.open).toBe(false);
    });

    it("keeps focus on the combobox and has no active option while closed", async () => {
      const { combobox, press } = await setup();

      expect(combobox.ariaActiveDescendantElement).toBe(null);
      await press("Enter");
      expect(combobox.matches(":focus")).toBe(true);
    });
  });

  describe("moving", () => {
    it("moves with ArrowDown / ArrowUp, skipping disabled options and stopping at the ends", async () => {
      const { press, active } = await setup();
      await press("Enter");

      await press("ArrowDown");
      await press("ArrowDown");
      expect(active()).toBe("banana");

      await press("ArrowDown");
      expect(active()).toBe("cherry");

      await press("ArrowDown");
      expect(active()).toBe("cherry");

      await press("ArrowUp");
      expect(active()).toBe("banana");
    });

    it("moves to the first / last option with Home / End", async () => {
      const { press, active } = await setup();
      await press("Enter");

      await press("End");
      expect(active()).toBe("cherry");

      await press("Home");
      expect(active()).toBe("apple");
    });

    it("marks the active option with :state(active)", async () => {
      const { select, press } = await setup();
      await press("Enter");
      await press("ArrowDown");

      const active = [...select.querySelectorAll("tp-option")].filter(option => option.matches(":state(active)"));
      expect(active.map(option => option.value)).toEqual(["apricot"]);
    });

    it("marks the active option with data-active, for engines without custom states", async () => {
      const { select, press } = await setup();
      await press("Enter");
      await press("ArrowDown");

      const active = [...select.querySelectorAll("tp-option[data-active]")] as HTMLElement[];
      expect(active.map(option => option.getAttribute("value"))).toEqual(["apricot"]);
    });
  });

  describe("picking", () => {
    it("selects the active option with Enter and closes (single-select)", async () => {
      const { select, press, changes } = await setup();
      await press("Enter");
      await press("ArrowDown");

      await press("Enter");

      expect(select.value).toBe("apricot");
      expect(select.open).toBe(false);
      expect(changes.map(({ value, userInitiated }) => ({ value, userInitiated }))).toEqual([{ value: "apricot", userInitiated: true }]);
    });

    it("keeps the active option selected when picked again (single-select)", async () => {
      const { select, press } = await setup('value="apple"');
      await press("Enter");

      await press(" ");

      expect(select.value).toBe("apple");
      expect(select.open).toBe(false);
    });

    it("selects the active option with Alt+ArrowUp and closes", async () => {
      const { select, press } = await setup();
      await press("Enter");
      await press("End");

      await press("ArrowUp", { altKey: true });

      expect(select.value).toBe("cherry");
      expect(select.open).toBe(false);
    });

    it("toggles options with Space and stays open (multi-select)", async () => {
      const { select, press } = await setup('max="infinite"');
      await press("Enter");

      await press(" ");
      await press("ArrowDown");
      await press(" ");
      expect(select.value).toBe("apple,apricot");
      expect(select.open).toBe(true);

      await press(" ");
      expect(select.value).toBe("apple");
    });

    it("evicts the oldest pick past max and closes once the quota is full (multi-select)", async () => {
      const { select, press } = await setup('max="2"');
      await press("Enter");

      await press("Enter");
      await press("ArrowDown");
      await press("Enter");
      expect(select.value).toBe("apple,apricot");
      expect(select.open).toBe(false);

      await press("Enter");
      await press("End");
      await press("Enter");
      expect(select.value).toBe("apricot,cherry");
    });

    it("respects min when toggling off", async () => {
      const { select, press } = await setup('max="infinite" min="1" value="apple"');
      await press("Enter");

      await press(" ");

      expect(select.value).toBe("apple");
    });
  });

  describe("closing", () => {
    it("closes on Escape and keeps focus on the combobox, without changing the value", async () => {
      const { select, combobox, press } = await setup('value="apple"');
      await press("Enter");
      await press("ArrowDown");

      expect(await press("Escape")).toBe(true);

      expect(select.open).toBe(false);
      expect(select.value).toBe("apple");
      expect(combobox.matches(":focus")).toBe(true);
      expect(combobox.ariaActiveDescendantElement).toBe(null);
    });

    it("leaves Escape alone while closed", async () => {
      const { press } = await setup();

      expect(await press("Escape")).toBe(false);
    });

    it("closes on Tab and lets focus move on", async () => {
      const { select, press } = await setup();
      await press("Enter");

      expect(await press("Tab")).toBe(false);

      expect(select.open).toBe(false);
    });

    it("dispatches toggle on the host", async () => {
      const { select, press } = await setup();
      const states: string[] = [];
      select.addEventListener("toggle", event => states.push((event as ToggleEvent).newState));

      await press("Enter");
      await press("Escape");

      expect(states).toEqual(["open", "closed"]);
    });
  });

  describe("type-ahead", () => {
    it("opens on and points at the first option starting with the typed text", async () => {
      const { select, type, active } = await setup();

      await type("ch");

      expect(select.open).toBe(true);
      expect(active()).toBe("cherry");
    });

    it("cycles through the options starting with a repeated character", async () => {
      const { press, type, active } = await setup();
      await press("Enter");

      await type("a");
      expect(active()).toBe("apricot");

      await type("a");
      expect(active()).toBe("apple");
    });

    it("extends the query with Space while typing", async () => {
      const { type, press, active } = await setup(undefined, `
        <tp-option value="1">New York</tp-option>
        <tp-option value="2">New Delhi</tp-option>
        <tp-option value="3">Newark</tp-option>
      `);

      await type("new");
      expect(active()).toBe("1");

      await press(" ");
      await type("d");
      expect(active()).toBe("2");
    });

    it("starts a new query after a pause", async () => {
      const { type, active } = await setup();

      await type("b");
      expect(active()).toBe("banana");

      await settle(600);
      await type("c");
      expect(active()).toBe("cherry");
    });
  });

  describe("pointer", () => {
    it("keeps focus on the combobox when an option is clicked", async () => {
      const { select, combobox, press } = await setup();
      await press("Enter");
      const option = select.querySelector<OptionElement>('tp-option[value="banana"]')!;

      const down = new MouseEvent("mousedown", { bubbles: true, composed: true, cancelable: true });
      option.dispatchEvent(down);
      option.click();
      await settle();

      expect(down.defaultPrevented).toBe(true);
      expect(select.value).toBe("banana");
      expect(combobox.matches(":focus")).toBe(true);
    });

    it("ignores clicks on a disabled option", async () => {
      const { select, press } = await setup();
      await press("Enter");

      select.querySelector<OptionElement>('tp-option[value="blueberry"]')!.click();
      await settle();

      expect(select.value).toBe("");
    });
  });

  describe("programmatic changes", () => {
    it("reports changes made by code as not user-initiated", async () => {
      const { select, changes } = await setup();

      select.value = "cherry";
      await settle();
      await select.updateComplete;

      expect(changes.map(({ value, userInitiated }) => ({ value, userInitiated }))).toEqual([{ value: "cherry", userInitiated: false }]);
    });

    it("keeps a user's pick when options are added later", async () => {
      const { select, press } = await setup('value="apple"');
      await press("Enter");
      await press("End");
      await press("Enter");

      select.insertAdjacentHTML("beforeend", '<tp-option value="date">Date</tp-option>');
      await settle();

      expect(select.value).toBe("cherry");
    });

    it("selects a written value once its options arrive", async () => {
      const { select } = await setup("", "");

      select.value = "kiwi";
      await settle();
      select.insertAdjacentHTML("beforeend", '<tp-option value="kiwi">Kiwi</tp-option>');
      await settle();

      expect(select.value).toBe("kiwi");
    });
  });
});
