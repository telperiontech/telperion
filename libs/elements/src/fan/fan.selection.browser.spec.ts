import { afterEach, describe, expect, it, vi } from "vitest";

import "./index";
import "../select/index";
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

  describe("settling", () => {
    /** The values of the `tp-value-settle` events, and the events in order. */
    const watch = (fan: FanElement) => {
      const settled: string[] = [];
      const order: string[] = [];

      fan.addEventListener("tp-value-settle", () => {
        settled.push(fan.value);
        order.push("settle");
      });
      fan.addEventListener("change", () => order.push("change"));

      return { settled, order };
    };

    it("settles on the first option when an empty value is written", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Size" value="m">${SIZES}</tp-fan>`);
      const { settled } = watch(fan);

      fan.value = null as unknown as string;
      await settle();

      expect(settled.at(-1)).toBe("s");
    });

    it("settles again when the write leaves the value as it was", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Size">${SIZES}</tp-fan>`);
      const { settled } = watch(fan);

      fan.value = "";
      await settle();

      expect(fan.value).toBe("s");
      expect(settled).toEqual(["s"]);
    });

    it("settles on the first option that arrives without a value", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Size"></tp-fan>`);
      const { settled } = watch(fan);

      fan.innerHTML = SIZES;
      await vi.waitFor(() => expect(settled.at(-1)).toBe("s"));
    });

    it("does not settle on a stand-in while a written value waits for its option", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Size" value="l"></tp-fan>`);
      const { settled } = watch(fan);

      fan.innerHTML = SIZES;
      await vi.waitFor(() => expect(fan.value).toBe("l"));

      expect(settled).not.toContain("s");
      expect(settled.at(-1)).toBe("l");
    });

    it("settles on the first option for a value no option has", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Size" value="m">${SIZES}</tp-fan>`);
      const { settled } = watch(fan);

      fan.value = "xxl";
      await vi.waitFor(() => expect(settled.at(-1)).toBe("s"));
    });

    it("does not settle while there is no option for a written value", async () => {
      const { fan } = await setup(`<tp-fan aria-label="Size"></tp-fan>`);
      const { settled } = watch(fan);

      fan.value = "l";
      await settle(60);

      expect(settled).toEqual([]);
    });

    it("is not announced by <tp-select>, which picks no value itself", async () => {
      document.body.innerHTML = `<tp-select aria-label="Size" value="xxl">${SIZES}</tp-select>`;

      const select = document.querySelector("tp-select")!;
      const settled: string[] = [];

      select.addEventListener("tp-value-settle", () => settled.push(select.value));
      await settle(60);
      select.value = "";
      await settle(60);

      expect(settled).toEqual([]);
    });

    it("settles after the change event of a pick", async () => {
      const { fan, option } = await setup(`<tp-fan aria-label="Size" value="m">${SIZES}</tp-fan>`);
      const { order } = watch(fan);

      fan.showPopover();
      await settle();
      option("l").click();
      await settle();

      expect(order).toEqual(["change", "settle"]);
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
