import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CopyElement } from "./copy-element";

async function mount(markup: string): Promise<CopyElement> {
  document.body.innerHTML = markup;

  const element = document.querySelector("tp-copy") as CopyElement;

  await element.updateComplete;

  return element;
}

const button = (element: CopyElement) => element.shadowRoot!.querySelector("button")!;

function clipboard(writeText: (text: string) => Promise<void>): void {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
}

describe("<tp-copy>", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("registers the custom element", () => {
    expect(customElements.get("tp-copy")).toBe(CopyElement);
  });

  it("renders a labelled button with the slotted text", async () => {
    const element = await mount(`<tp-copy value="x" label="Copy the token">Copy</tp-copy>`);

    expect(button(element).getAttribute("aria-label")).toBe("Copy the token");
    expect(button(element).getAttribute("type")).toBe("button");
    expect(element.shadowRoot!.querySelector("slot")).not.toBeNull();
    expect(element.textContent).toBe("Copy");
  });

  it("copies its value on click and fires tp-copy", async () => {
    const writeText = vi.fn(async () => undefined);
    clipboard(writeText);
    const element = await mount(`<tp-copy value="bcn_secret"></tp-copy>`);
    const listener = vi.fn();
    document.body.addEventListener("tp-copy", listener);

    button(element).click();
    await vi.waitFor(() => expect(listener).toHaveBeenCalled());
    await element.updateComplete;

    expect(writeText).toHaveBeenCalledWith("bcn_secret");
    expect(listener.mock.calls[0][0].detail).toEqual({ value: "bcn_secret", success: true });
    expect(element.hasAttribute("copied")).toBe(true);
    expect(button(element).getAttribute("aria-label")).toBe("Copied");
  });

  it("resets the copied state after duration", async () => {
    clipboard(async () => undefined);
    const element = await mount(`<tp-copy value="x" duration="500"></tp-copy>`);
    vi.useFakeTimers();

    await element.copy();
    await element.updateComplete;
    expect(element.copied).toBe(true);

    vi.advanceTimersByTime(500);
    await element.updateComplete;
    expect(element.copied).toBe(false);
    expect(element.hasAttribute("copied")).toBe(false);
  });

  it("reports a failed copy and stays uncopied", async () => {
    clipboard(async () => {
      throw new Error("denied");
    });
    Object.defineProperty(document, "execCommand", { configurable: true, value: () => false });
    const element = await mount(`<tp-copy value="x"></tp-copy>`);
    const listener = vi.fn();
    element.addEventListener("tp-copy", listener);

    await expect(element.copy()).resolves.toBe(false);

    expect(listener.mock.calls[0][0].detail).toEqual({ value: "x", success: false });
    expect(element.copied).toBe(false);
  });

  it("does not copy while disabled", async () => {
    const writeText = vi.fn(async () => undefined);
    clipboard(writeText);
    const element = await mount(`<tp-copy value="x" disabled></tp-copy>`);

    button(element).click();
    await element.updateComplete;

    expect(button(element).disabled).toBe(true);
    expect(writeText).not.toHaveBeenCalled();
  });
});
