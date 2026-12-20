import { afterEach, describe, expect, it } from "vitest";

import "./index";
import type { SelectChangeEvent } from "../select/select-change-event";
import type { OptionElement } from "../select/option.element";
import type { FanElement } from "./fan.element";

/** Lets the debounced value assignment, the async popover `toggle` event and the animation run. */
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
const SIZES = `
  <tp-option value="s">S</tp-option>
  <tp-option value="m">M</tp-option>
  <tp-option value="l">L</tp-option>
`;
const setup = async (attrs = "", wrapper = (fan: string) => fan) => {
  document.body.innerHTML = wrapper(`<tp-fan aria-label="Size" value="m" ${attrs}>${SIZES}</tp-fan>`);

  const fan = document.querySelector("tp-fan") as FanElement;
  await fan.updateComplete;
  await settle();

  const trigger = fan.shadowRoot!.querySelector<HTMLElement>("[part=trigger]")!;
  trigger.focus();

  const changes: SelectChangeEvent[] = [];
  fan.addEventListener("change", event => changes.push(event as SelectChangeEvent));

  /** Presses `key` on the trigger. */
  const press = async (key: string, init: KeyboardEventInit = {}) => {
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true, ...init }));
    await settle();
    await fan.updateComplete;
  };

  return {
    fan,
    trigger,
    changes,
    press,
    option: (value: string) => fan.querySelector<OptionElement>(`tp-option[value="${value}"]`)!,
    active: () => fan.querySelector<OptionElement>("tp-option[data-active]")?.value ?? null,
  };
};

describe("<tp-fan> interaction", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  describe("pointer", () => {
    it("opens when the trigger is clicked", async () => {
      const { fan, trigger } = await setup();

      trigger.click();
      await settle();

      expect(fan.open).toBe(true);
    });

    it("picks a clicked option and folds up", async () => {
      const { fan, trigger, option, changes } = await setup();

      trigger.click();
      await settle();
      option("l").click();
      await settle();
      await fan.updateComplete;

      expect(fan.value).toBe("l");
      expect(fan.open).toBe(false);
      expect(changes.map(change => [change.value, change.userInitiated])).toEqual([["l", true]]);
    });

    it("only folds up when the selected option is clicked", async () => {
      const { fan, trigger, option, changes } = await setup();

      trigger.click();
      await settle();
      option("m").click();
      await settle();

      expect(fan.value).toBe("m");
      expect(fan.open).toBe(false);
      expect(changes).toHaveLength(0);
    });

    it("does not pick a disabled option", async () => {
      const { fan, trigger, option } = await setup();

      option("l").disabled = true;
      trigger.click();
      await settle();
      option("l").click();
      await settle();

      expect(fan.value).toBe("m");
      expect(fan.open).toBe(true);
    });

    it("does nothing while disabled", async () => {
      const { fan, trigger } = await setup("disabled");

      trigger.click();
      await settle();

      expect(fan.open).toBe(false);
    });
  });

  describe("keyboard on the inline axis", () => {
    it("opens on the selected option with an arrow along the axis", async () => {
      const { fan, press, active } = await setup();

      await press("ArrowRight");

      expect(fan.open).toBe(true);
      expect(active()).toBe("m");
    });

    it("moves with ArrowLeft / ArrowRight and picks with Enter", async () => {
      const { fan, press, changes } = await setup();

      await press("Enter");
      await press("ArrowRight");
      await press("Enter");

      expect(fan.value).toBe("l");
      expect(fan.open).toBe(false);
      expect(changes.map(change => change.userInitiated)).toEqual([true]);
    });

    it("leaves ArrowUp / ArrowDown alone", async () => {
      const { fan, press } = await setup();

      await press("ArrowDown");

      expect(fan.open).toBe(false);
    });

    it("swaps the arrows in right-to-left text", async () => {
      const { fan, press } = await setup("", markup => `<div dir="rtl">${markup}</div>`);

      await press("Enter");
      await press("ArrowLeft");
      await press("Enter");

      expect(fan.value).toBe("l");
    });

    it("closes with Escape and keeps the selection", async () => {
      const { fan, press } = await setup();

      await press("Enter");
      await press("ArrowRight");
      await press("Escape");

      expect(fan.open).toBe(false);
      expect(fan.value).toBe("m");
    });
  });

  describe("keyboard on the block axis", () => {
    it("moves with ArrowUp / ArrowDown", async () => {
      const { fan, press } = await setup(`axis="block"`);

      await press("ArrowDown");
      expect(fan.open).toBe(true);

      await press("ArrowUp");
      await press("Enter");

      expect(fan.value).toBe("s");
    });

    it("leaves ArrowLeft / ArrowRight alone", async () => {
      const { fan, press } = await setup(`axis="block"`);

      await press("ArrowRight");

      expect(fan.open).toBe(false);
    });
  });
});
