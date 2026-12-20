import { afterEach, describe, expect, it, vi } from "vitest";

import "./index";
import type { SelectChangeEvent } from "../select/select-change-event";
import type { OptionElement } from "../select/option.element";
import type { FanElement } from "./fan.element";

/** Lets the debounced value assignment and the async popover `toggle` event run. */
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
const SIZES = `
  <tp-option value="s">S</tp-option>
  <tp-option value="m">M</tp-option>
  <tp-option value="l">L</tp-option>
`;
const setup = async (markup: string) => {
  document.body.innerHTML = markup;

  const fan = document.querySelector("tp-fan") as FanElement;
  await fan.updateComplete;
  await settle();

  const changes: SelectChangeEvent[] = [];
  fan.addEventListener("change", event => changes.push(event as SelectChangeEvent));

  return {
    fan,
    changes,
    option: (value: string) => fan.querySelector<OptionElement>(`tp-option[value="${value}"]`)!,
    trigger: fan.shadowRoot!.querySelector<HTMLElement>("[part=trigger]")!,
  };
};

describe("<tp-fan> selection", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  describe("always one option", () => {
    it("selects the option of its value", async () => {
      const { fan, option } = await setup(`<tp-fan aria-label="Size" value="m">${SIZES}</tp-fan>`);

      expect(fan.value).toBe("m");
      expect(option("m").hasAttribute("selected")).toBe(true);
    });

    it("selects the first option without a value", async () => {
      const { fan, option } = await setup(`<tp-fan aria-label="Size">${SIZES}</tp-fan>`);

      expect(fan.value).toBe("s");
      expect(option("s").hasAttribute("selected")).toBe(true);
    });

    it("skips disabled options for the default", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Size"><tp-option value="s" disabled>S</tp-option><tp-option value="m">M</tp-option></tp-fan>`);

      expect(fan.value).toBe("m");
    });

    it("takes the first option when every option is disabled", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Size"><tp-option value="s" disabled>S</tp-option><tp-option value="m" disabled>M</tp-option></tp-fan>`);

      expect(fan.value).toBe("s");
    });

    it("falls back to the first option for an unknown or empty value", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Size" value="m">${SIZES}</tp-fan>`);

      fan.value = "xxl";
      await settle();
      expect(fan.value).toBe("s");

      fan.value = "l";
      await settle();
      fan.value = "";
      await settle();
      expect(fan.value).toBe("s");
    });

    it("falls back to the first option when the selected one goes away", async () => {
      const { fan, option } = await setup(`<tp-fan aria-label="Size" value="l">${SIZES}</tp-fan>`);

      option("l").remove();
      await settle();

      expect(fan.value).toBe("s");
    });

    it("keeps the selection when the selected option is picked again", async () => {
      const { fan, option } = await setup(`<tp-fan aria-label="Size" value="m">${SIZES}</tp-fan>`);

      fan.deselectOption(option("m"));
      fan.toggleOption(option("m"));
      await settle();

      expect(fan.value).toBe("m");
    });

    it("shows a copy of the selected option in the trigger", async () => {
      const { fan, trigger } = await setup(`<tp-fan aria-label="Size" value="m">${SIZES}</tp-fan>`);

      expect(trigger.querySelector("tp-selected-content")?.textContent?.trim()).toBe("M");

      fan.value = "l";
      await settle();
      await fan.updateComplete;

      expect(trigger.querySelector("tp-selected-content")?.textContent?.trim()).toBe("L");
    });
  });

  describe("options that arrive later", () => {
    it("selects the first one, without a change event", async () => {
      const { fan, changes } = await setup(`<tp-fan aria-label="Size"></tp-fan>`);

      fan.innerHTML = SIZES;
      await settle();
      await fan.updateComplete;

      expect(fan.value).toBe("s");
      expect(changes).toHaveLength(0);
    });

    it("waits for the option of a written value", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Size" value="l"></tp-fan>`);

      fan.innerHTML = SIZES;

      // The first option stands in until the one of the value has registered too.
      await vi.waitFor(() => expect(fan.value).toBe("l"));
    });
  });

  describe("without any option", () => {
    it("is an empty, disabled trigger that shows the empty slot", async () => {
      const { trigger } = await setup(`<tp-fan aria-label="Size"><span slot="empty">No sizes</span></tp-fan>`);

      expect(trigger.getAttribute("aria-disabled")).toBe("true");
      expect(trigger.hasAttribute("tabindex")).toBe(false);
      expect(trigger.querySelector<HTMLSlotElement>("slot[name=empty]")?.assignedElements()[0]?.textContent).toBe("No sizes");
    });

    it("does not open", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Size"></tp-fan>`);

      fan.showPopover();
      await settle();

      expect(fan.open).toBe(false);
    });

    it("stays out of the form, and is invalid when required", async () => {
      document.body.innerHTML = `<form><tp-fan name="size" aria-label="Size" required></tp-fan></form>`;

      const form = document.querySelector("form")!;
      const fan = document.querySelector("tp-fan") as FanElement;
      await fan.updateComplete;
      await settle();

      expect(new FormData(form).has("size")).toBe(false);
      expect(fan.validity.valueMissing).toBe(true);
    });
  });

  describe("in a form", () => {
    it("submits the selected value, the first option by default", async () => {
      document.body.innerHTML = `<form><tp-fan name="size" aria-label="Size">${SIZES}</tp-fan></form>`;

      const form = document.querySelector("form")!;
      const fan = document.querySelector("tp-fan") as FanElement;
      await fan.updateComplete;
      await settle();

      expect(new FormData(form).get("size")).toBe("s");
      expect(fan.validity.valid).toBe(true);
    });

    it("resets to its initial value", async () => {
      document.body.innerHTML = `<form><tp-fan name="size" aria-label="Size" value="m">${SIZES}</tp-fan></form>`;

      const form = document.querySelector("form")!;
      const fan = document.querySelector("tp-fan") as FanElement;
      await fan.updateComplete;
      await settle();

      fan.value = "l";
      await settle();
      form.reset();
      await settle();

      expect(fan.value).toBe("m");
    });

    it("fires change for a programmatic change, not user-initiated", async () => {
      const { fan, changes } = await setup(`<tp-fan aria-label="Size" value="m">${SIZES}</tp-fan>`);

      fan.value = "l";
      await settle();
      await fan.updateComplete;

      expect(changes.map(change => [change.value, change.userInitiated])).toEqual([["l", false]]);
    });
  });
});
