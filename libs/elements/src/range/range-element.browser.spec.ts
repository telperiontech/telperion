import { afterEach, describe, expect, it } from "vitest";

import "./range-element";
import type { RangeElement } from "./range-element";

describe("tp-range", () => {
  const mount = async (attributes = "", wrap = (html: string) => html) => {
    document.body.innerHTML = wrap(`<tp-range ${attributes} style="inline-size: 200px"></tp-range>`);

    const element = document.querySelector("tp-range") as RangeElement;
    await element.updateComplete;

    return element;
  };
  /** The events the element fires, as "input:<value>" and "change:<value>" */
  const record = (element: RangeElement) => {
    const events: string[] = [];

    element.addEventListener("input", () => events.push(`input:${element.value}`));
    element.addEventListener("change", () => events.push(`change:${element.value}`));

    return events;
  };
  const key = async (element: RangeElement, name: string) => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
    await element.updateComplete;
  };
  /** A pointer event at `fraction` of the element's width */
  const pointer = (element: RangeElement, type: string, fraction: number) => {
    const { left, width, top } = element.getBoundingClientRect();

    element.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 1, button: 0, isPrimary: true, clientX: left + fraction * width, clientY: top + 2,
    }));
  };

  afterEach(() => {
    document.body.innerHTML = "";
  });

  describe("value", () => {
    it("starts in the middle like a native range", async () => {
      expect((await mount()).value).toBe(50);
      expect((await mount('min="0" max="10" step="4"')).value).toBe(4);
    });

    it("is clamped, snapped and decimal-safe", async () => {
      const element = await mount('min="0" max="1" step="0.1"');

      element.value = 0.1 + 0.2;
      expect(element.value).toBe(0.3);

      element.value = 7;
      expect(element.value).toBe(1);
    });

    it("follows new bounds", async () => {
      const element = await mount('value="80"');

      element.max = 50;
      expect(element.value).toBe(50);
    });
  });

  describe("accessibility", () => {
    it("is a slider with its value, bounds and value text", async () => {
      const element = await mount('min="10" max="20" value="12"');

      expect(element.internals.role).toBe("slider");
      expect(element.internals.ariaValueNow).toBe("12");
      expect(element.internals.ariaValueMin).toBe("10");
      expect(element.internals.ariaValueMax).toBe("20");
      expect(element.internals.ariaValueText).toBeNull();

      element.format = value => `${value} °C`;
      await element.updateComplete;

      expect(element.internals.ariaValueText).toBe("12 °C");
    });

    it("is reachable by Tab unless disabled, keeping a tabindex the page gave it", async () => {
      const element = await mount();

      expect(element.getAttribute("tabindex")).toBe("0");

      element.disabled = true;
      await element.updateComplete;

      expect(element.hasAttribute("tabindex")).toBe(false);
      expect(element.internals.ariaDisabled).toBe("true");
      expect((await mount('tabindex="3"')).getAttribute("tabindex")).toBe("3");
    });

    it("is named by its label", async () => {
      const element = await mount('id="volume"', html => `<label for="volume">Volume</label>${html}`);

      expect([...element.labels].map(label => label.textContent)).toEqual(["Volume"]);
    });
  });

  describe("keyboard", () => {
    it("moves by a step, a page and to the ends, firing input and change", async () => {
      const element = await mount('value="50"');
      const events = record(element);

      await key(element, "ArrowRight");
      await key(element, "ArrowDown");
      await key(element, "PageUp");
      await key(element, "Home");
      await key(element, "End");

      expect(events).toEqual(["input:51", "change:51", "input:50", "change:50", "input:60", "change:60", "input:0", "change:0", "input:100", "change:100"]);
    });

    it("fires nothing at an end it cannot pass, and leaves other keys alone", async () => {
      const element = await mount('value="100"');
      const events = record(element);
      const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });

      await key(element, "ArrowUp");
      element.dispatchEvent(tab);

      expect(events).toEqual([]);
      expect(tab.defaultPrevented).toBe(false);
    });

    it("swaps left and right in right-to-left", async () => {
      const element = await mount('value="50" dir="rtl"');

      await key(element, "ArrowRight");

      expect(element.value).toBe(49);
    });

    it("does nothing while disabled", async () => {
      const element = await mount('value="50" disabled');

      await key(element, "ArrowRight");

      expect(element.value).toBe(50);
    });
  });

  describe("pointer", () => {
    it("jumps to the pressed point, follows the drag, and fires change on release", async () => {
      const element = await mount('value="50"');
      const events = record(element);

      pointer(element, "pointerdown", 0.2);
      pointer(element, "pointermove", 0.3);
      pointer(element, "pointermove", 0.3);
      pointer(element, "pointerup", 0.3);

      expect(events).toEqual(["input:20", "input:30", "change:30"]);
      expect(document.activeElement).toBe(element);
    });

    it("fires no change when the drag ends where it began", async () => {
      const element = await mount('value="50"');
      const events = record(element);

      pointer(element, "pointerdown", 0.5);
      pointer(element, "pointerup", 0.5);

      expect(events).toEqual([]);
    });

    it("sets --tp-range-fill on the track", async () => {
      const element = await mount('value="25"');
      const track = element.shadowRoot!.querySelector("[part=track]") as HTMLElement;

      expect(track.style.getPropertyValue("--tp-range-fill")).toBe("25%");
    });
  });

  describe("forms", () => {
    const inForm = (html: string) => `<form>${html}<button type="reset">Reset</button></form>`;

    it("submits its value under its name", async () => {
      const element = await mount('name="volume" value="40"', inForm);

      expect(new FormData(element.form!).get("volume")).toBe("40");

      element.value = 41;
      await element.updateComplete;

      expect(new FormData(element.form!).get("volume")).toBe("41");
    });

    it("goes back to its value attribute on reset", async () => {
      const element = await mount('name="volume" value="40"', inForm);

      element.value = 90;
      element.form!.reset();
      await element.updateComplete;

      expect(element.value).toBe(40);
    });

    it("is disabled by a disabled fieldset", async () => {
      const element = await mount('name="volume"', html => `<form><fieldset disabled>${html}</fieldset></form>`);

      await element.updateComplete;

      expect(element.disabled).toBe(true);
    });
  });
});
