import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DurationElement } from "./duration-element";
import "./duration-element";

const NOW = new Date("2024-06-15T09:00:00.000Z");
const HOUR = 3_600_000;

async function mount(markup: string): Promise<DurationElement> {
  document.body.innerHTML = markup;

  const element = document.querySelector("tp-duration") as DurationElement;

  await element.updateComplete;

  return element;
}

const time = (element: DurationElement) => element.shadowRoot!.querySelector("time")!;
const text = (element: DurationElement) => time(element).textContent;

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("live <tp-duration>", () => {
  const ended = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(NOW);
    document.addEventListener("tp-duration-end", ended);
  });

  afterEach(() => {
    document.body.innerHTML = "";
    document.removeEventListener("tp-duration-end", ended);
    ended.mockReset();
    setVisibility("visible");
    vi.useRealTimers();
  });

  describe("since", () => {
    it("counts up every second", async () => {
      const element = await mount(`<tp-duration since="2024-06-15T08:59:02Z"></tp-duration>`);
      expect(text(element)).toBe("58s");

      await vi.advanceTimersByTimeAsync(1000);
      expect(text(element)).toBe("59s");

      await vi.advanceTimersByTimeAsync(1000);
      expect(text(element)).toBe("1m");
      expect(time(element).getAttribute("datetime")).toBe("PT1M");
    });

    it("shows only what has fully passed", async () => {
      const element = await mount(`<tp-duration since="2024-06-15T08:59:59.100Z"></tp-duration>`);

      expect(text(element)).toBe("0s");
      expect(time(element).getAttribute("datetime")).toBe("PT0S");
    });

    it("stays at zero until a moment ahead, then counts", async () => {
      const element = await mount(`<tp-duration since="2024-06-15T09:00:02Z"></tp-duration>`);
      expect(text(element)).toBe("0s");

      await vi.advanceTimersByTimeAsync(5000);
      expect(text(element)).toBe("3s");
      expect(ended).not.toHaveBeenCalled();
    });

    it("stops ticking when it gets an end", async () => {
      const element = await mount(`<tp-duration since="2024-06-15T08:59:50Z"></tp-duration>`);
      expect(vi.getTimerCount()).toBe(1);

      element.until = NOW;
      await element.updateComplete;
      expect(text(element)).toBe("10s");
      expect(vi.getTimerCount()).toBe(0);
    });

    it("stops ticking when disconnected and catches up on reconnect", async () => {
      const element = await mount(`<tp-duration since="2024-06-15T08:59:50Z"></tp-duration>`);

      element.remove();
      expect(vi.getTimerCount()).toBe(0);

      await vi.advanceTimersByTimeAsync(5000);
      document.body.append(element);
      await element.updateComplete;
      expect(text(element)).toBe("15s");
      expect(vi.getTimerCount()).toBe(1);
    });

    it("shares one timer between elements", async () => {
      await mount(`<tp-duration since="2024-06-15T08:00:00Z"></tp-duration><tp-duration since="2024-06-14"></tp-duration>`);

      expect(vi.getTimerCount()).toBe(1);
    });

    it("follows a locale change", async () => {
      const element = await mount(
        `<tp-duration since="2024-06-15T08:56:40Z" format="long" locale="en"></tp-duration>`,
      );
      expect(text(element)).toBe("3 minutes, 20 seconds");

      element.locale = "tr";
      await vi.advanceTimersByTimeAsync(1000);
      expect(text(element)).toBe("3 dakika 21 saniye");
    });
  });

  describe("until", () => {
    it("counts down, stops at zero and fires tp-duration-end once", async () => {
      const element = await mount(`<tp-duration until="2024-06-15T09:00:03Z" format="clock"></tp-duration>`);
      expect(text(element)).toBe("0:03");

      await vi.advanceTimersByTimeAsync(2000);
      expect(text(element)).toBe("0:01");
      expect(ended).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1000);
      expect(text(element)).toBe("0:00");
      expect(ended).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);

      await vi.advanceTimersByTimeAsync(10_000);
      element.requestUpdate();
      await element.updateComplete;
      expect(text(element)).toBe("0:00");
      expect(ended).toHaveBeenCalledTimes(1);
    });

    it("ends at the moment itself, between two ticks, and shows no zero before it", async () => {
      const element = await mount(`<tp-duration until="2024-06-15T09:00:01.300Z"></tp-duration>`);
      expect(text(element)).toBe("2s");

      await vi.advanceTimersByTimeAsync(1299);
      expect(text(element)).toBe("1s");
      expect(ended).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1);
      expect(text(element)).toBe("0s");
      expect(ended).toHaveBeenCalledTimes(1);
    });

    it("ends while the tab is hidden", async () => {
      await mount(`<tp-duration until="2024-06-15T09:00:05Z"></tp-duration>`);

      setVisibility("hidden");
      await vi.advanceTimersByTimeAsync(5000);

      expect(ended).toHaveBeenCalledTimes(1);
    });

    it("fires once when it is already over", async () => {
      const element = await mount(`<tp-duration until="2024-06-15T08:00:00Z"></tp-duration>`);
      expect(text(element)).toBe("0s");
      expect(ended).toHaveBeenCalledTimes(1);

      element.remove();
      document.body.append(element);
      await element.updateComplete;
      expect(ended).toHaveBeenCalledTimes(1);
    });

    it("starts again with a new until", async () => {
      const element = await mount(`<tp-duration until="2024-06-15T09:00:01Z"></tp-duration>`);

      await vi.advanceTimersByTimeAsync(1000);
      expect(ended).toHaveBeenCalledTimes(1);

      element.until = Date.now() + 2000;
      await element.updateComplete;
      expect(text(element)).toBe("2s");

      await vi.advanceTimersByTimeAsync(2000);
      expect(ended).toHaveBeenCalledTimes(2);
    });

    it("can be started again by a listener of its end", async () => {
      const element = await mount(`<tp-duration until="2024-06-15T09:00:01Z"></tp-duration>`);
      const restart = vi.fn(() => {
        element.until = Date.now() + 3000;
      });

      element.addEventListener("tp-duration-end", restart, { once: true });
      await vi.advanceTimersByTimeAsync(1000);
      await element.updateComplete;
      expect(restart).toHaveBeenCalledTimes(1);
      expect(text(element)).toBe("3s");

      await vi.advanceTimersByTimeAsync(3000);
      expect(text(element)).toBe("0s");
      expect(ended).toHaveBeenCalledTimes(2);
    });

    it("goes on when it is moved within the document, and ends once", async () => {
      const element = await mount(`<tp-duration until="2024-06-15T09:00:02Z"></tp-duration><p></p>`);

      document.querySelector("p")!.append(element);
      await element.updateComplete;
      expect(vi.getTimerCount()).toBe(2);

      await vi.advanceTimersByTimeAsync(2000);
      expect(text(element)).toBe("0s");
      expect(ended).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("does not end after it was moved further away", async () => {
      const element = await mount(`<tp-duration until="2024-06-15T09:00:01Z"></tp-duration>`);

      element.until = NOW.getTime() + HOUR;
      await element.updateComplete;
      await vi.advanceTimersByTimeAsync(5000);

      expect(ended).not.toHaveBeenCalled();
      expect(text(element)).toBe("59m 55s");
    });

    it("cancels the end when disconnected", async () => {
      const element = await mount(`<tp-duration until="2024-06-15T09:00:01Z"></tp-duration>`);

      element.remove();
      expect(vi.getTimerCount()).toBe(0);
      await vi.advanceTimersByTimeAsync(5000);

      expect(ended).not.toHaveBeenCalled();
    });
  });
});
