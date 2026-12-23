import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DurationElement } from "./duration-element";

async function mount(markup: string): Promise<DurationElement> {
  document.body.innerHTML = markup;

  const element = document.querySelector("tp-duration") as DurationElement;

  await element.updateComplete;

  return element;
}

const time = (element: DurationElement) => element.shadowRoot!.querySelector("time")!;
const text = (element: DurationElement) => time(element).textContent;

describe("<tp-duration>", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("registers the custom element", () => {
    expect(customElements.get("tp-duration")).toBe(DurationElement);
  });

  describe("value", () => {
    it("renders a <time> with an ISO 8601 duration", async () => {
      const element = await mount(`<tp-duration value="200000" locale="en"></tp-duration>`);

      expect(text(element)).toBe("3m 20s");
      expect(time(element).getAttribute("datetime")).toBe("PT3M20S");
      expect(time(element).getAttribute("part")).toBe("time");
    });

    it("shows zero, also for a negative one", async () => {
      const element = await mount(`<tp-duration value="0"></tp-duration>`);
      expect(text(element)).toBe("0s");

      element.value = -5000;
      await element.updateComplete;
      expect(text(element)).toBe("0s");
      expect(time(element).getAttribute("datetime")).toBe("PT0S");
    });

    it("wins over since and until", async () => {
      const element = await mount(`<tp-duration value="5000" until="2099-01-01"></tp-duration>`);

      expect(text(element)).toBe("5s");
    });

    it("carries to the nearest unit", async () => {
      const element = await mount(`<tp-duration value="59600"></tp-duration>`);

      expect(text(element)).toBe("1m");
    });
  });

  describe("since and until", () => {
    it("shows the fixed time between them", async () => {
      vi.useFakeTimers();

      const element = await mount(
        `<tp-duration since="2024-01-22T10:00:00Z" until="2024-01-22T11:04:05Z"></tp-duration>`,
      );

      expect(text(element)).toBe("1h 4m");
      expect(time(element).getAttribute("datetime")).toBe("PT1H4M5S");
      expect(vi.getTimerCount()).toBe(0);

      vi.useRealTimers();
    });

    it("takes dates, epoch ms and strings", async () => {
      const element = await mount(`<tp-duration></tp-duration>`);

      element.since = new Date("2024-01-22T10:00:00Z");
      element.until = Date.UTC(2024, 0, 22, 10, 0, 42);
      await element.updateComplete;
      expect(text(element)).toBe("42s");

      element.until = "2024-01-22T10:02Z";
      await element.updateComplete;
      expect(text(element)).toBe("2m");
    });

    it("shows zero when they are swapped", async () => {
      const element = await mount(`<tp-duration since="2024-01-23" until="2024-01-22"></tp-duration>`);

      expect(text(element)).toBe("0s");
    });

    it("reads numeric dates in the locale's order", async () => {
      const element = await mount(
        `<tp-duration locale="tr" since="01/02/2024" until="02/02/2024"></tp-duration>`,
      );
      expect(text(element)).toBe("1d");
    });
  });

  describe("format", () => {
    it("supports long, clock and units", async () => {
      const element = await mount(`<tp-duration value="3725000" format="clock"></tp-duration>`);
      expect(text(element)).toBe("1:02:05");

      element.format = "long";
      element.locale = "en";
      await element.updateComplete;
      expect(text(element)).toBe("1 hour, 2 minutes");

      element.setAttribute("units", "3");
      await element.updateComplete;
      expect(text(element)).toBe("1 hour, 2 minutes, 5 seconds");
    });

    it("falls back to the defaults for unknown values", async () => {
      const element = await mount(`<tp-duration value="3725000" format="roman" units="x"></tp-duration>`);

      expect(text(element)).toBe("1h 2m");
    });

    it("uses the nearest lang, then the locale attribute when it changes", async () => {
      const element = await mount(`<div lang="tr"><tp-duration value="200000" format="long"></tp-duration></div>`);
      expect(text(element)).toBe("3 dakika 20 saniye");

      element.locale = "de";
      await element.updateComplete;
      expect(text(element)).toBe("3 Minuten, 20 Sekunden");
    });
  });

  describe("without a valid duration", () => {
    it.each(["", `value=""`, `value="soon"`, `since="nope"`, `since="nope" until="2024-01-22"`, `until=""`])(
      "shows its own content for <tp-duration %s>",
      async attributes => {
        const element = await mount(`<tp-duration ${attributes}>–</tp-duration>`);

        expect(element.shadowRoot!.querySelector("time")).toBeNull();
        expect(element.shadowRoot!.querySelector("slot")).not.toBeNull();
      },
    );

    it("hides its content once there is one", async () => {
      const element = await mount(`<tp-duration>–</tp-duration>`);

      element.value = 1000;
      await element.updateComplete;
      expect(text(element)).toBe("1s");
      expect(element.shadowRoot!.querySelector("slot")).toBeNull();

      element.value = undefined;
      await element.updateComplete;
      expect(element.shadowRoot!.querySelector("slot")).not.toBeNull();
    });
  });

  describe("accessibility", () => {
    beforeEach(() => {
      vi.useFakeTimers({ now: new Date("2024-06-15T09:00:00Z") });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("titles a fixed duration with all its units in words", async () => {
      const element = await mount(`<tp-duration value="3725000" locale="en"></tp-duration>`);

      expect(time(element).title).toBe("1 hour, 2 minutes, 5 seconds");
      expect(time(element).hasAttribute("role")).toBe(false);
    });

    it("makes a live duration a silent timer named in words", async () => {
      const element = await mount(`<tp-duration since="2024-06-15T08:56:40Z" locale="en"></tp-duration>`);

      expect(time(element).getAttribute("role")).toBe("timer");
      expect(time(element).getAttribute("aria-live")).toBe("off");
      expect(time(element).getAttribute("aria-label")).toBe("3 minutes, 20 seconds");
      expect(time(element).hasAttribute("title")).toBe(false);
    });
  });
});
