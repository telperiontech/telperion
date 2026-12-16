import { afterEach, describe, expect, it, vi } from "vitest";

import "./button.element";

import type { ButtonElement } from "./button.element";

describe("<tp-button pressed>", () => {
  /** The button and the `ElementInternals` it attached, where `role` and `aria-pressed` live. */
  const setup = async (markup: string): Promise<{ el: ButtonElement; internals: ElementInternals }> => {
    const attach = vi.spyOn(HTMLElement.prototype, "attachInternals");
    document.body.innerHTML = markup;

    const el = document.querySelector("tp-button") as ButtonElement;
    await el.updateComplete;

    return { el, internals: attach.mock.results[0]!.value as ElementInternals };
  };

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("is not a toggle button by default", async () => {
    const { el, internals } = await setup(`<tp-button>Bold</tp-button>`);

    expect(el.pressed).toBeNull();
    expect(internals.ariaPressed).toBeNull();
    expect(el.hasAttribute("pressed")).toBe(false);
    expect(internals.role).toBe("button");
  });

  it.each([
    [`pressed`, true, "true"],
    [`pressed="true"`, true, "true"],
    [`pressed="false"`, false, "false"],
  ])("reads the attribute %s as %s", async (attr, pressed, aria) => {
    const { el, internals } = await setup(`<tp-button ${attr}>Bold</tp-button>`);

    expect(el.pressed).toBe(pressed);
    expect(internals.ariaPressed).toBe(aria);
  });

  it("follows the property, reflects it and sets no ARIA attribute on the host", async () => {
    const { el, internals } = await setup(`<tp-button>Bold</tp-button>`);

    el.pressed = true;
    await el.updateComplete;
    expect(internals.ariaPressed).toBe("true");
    expect(el.getAttribute("pressed")).toBe("true");

    el.pressed = false;
    await el.updateComplete;
    expect(internals.ariaPressed).toBe("false");
    expect(el.getAttribute("pressed")).toBe("false");

    el.pressed = null;
    await el.updateComplete;
    expect(internals.ariaPressed).toBeNull();
    expect(el.hasAttribute("pressed")).toBe(false);

    expect(el.getAttributeNames().filter(name => name === "role" || name.startsWith("aria-"))).toEqual([]);
  });

  it("does not flip pressed on click", async () => {
    const { el } = await setup(`<tp-button pressed="false">Bold</tp-button>`);

    el.click();
    await el.updateComplete;

    expect(el.pressed).toBe(false);
  });
});
