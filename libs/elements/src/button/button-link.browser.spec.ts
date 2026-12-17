import { afterEach, describe, expect, it, vi } from "vitest";

import "./button.element";

import type { ButtonElement } from "./button.element";

describe("<tp-button href>", () => {
  /** The button, the `ElementInternals` it attached and the anchor in its shadow root. */
  const setup = async (markup: string): Promise<{ el: ButtonElement; internals: ElementInternals; anchor: HTMLAnchorElement }> => {
    const attach = vi.spyOn(HTMLElement.prototype, "attachInternals");
    document.body.innerHTML = markup;

    const el = document.querySelector("tp-button") as ButtonElement;
    await el.updateComplete;

    return {
      el,
      internals: attach.mock.results[0]!.value as ElementInternals,
      anchor: el.shadowRoot!.querySelector("a") as HTMLAnchorElement,
    };
  };
  /** Resolves with the URL the frame named `name` loads next. */
  const nextLoad = (name: string): Promise<string> => {
    const frame = document.querySelector(`iframe[name="${name}"]`) as HTMLIFrameElement;

    return new Promise(resolve => frame.addEventListener("load", () => resolve(frame.contentWindow!.location.href), { once: true }));
  };
  /** Whether `anchor` can take focus (an `<a>` without `href` reports `tabIndex` 0 all the same). */
  const focusable = (el: ButtonElement, anchor: HTMLAnchorElement): boolean => {
    anchor.focus();

    return el.shadowRoot!.activeElement === anchor;
  };
  /** A same-origin URL a frame can load; the test server answers it (with a 404, which loads too). */
  const target = (name: string): string => new URL(`/tp-button-link-target?${name}`, location.href).href;

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  describe("semantics", () => {
    it("is a link: a real anchor with the href wraps the content", async () => {
      const { el, anchor } = await setup(`<tp-button href="/start?x=1"><span>Continue</span></tp-button>`);

      expect(el.mode).toBe("link");
      expect(anchor.matches(":any-link")).toBe(true);
      expect(anchor.getAttribute("href")).toBe("/start?x=1");
      expect(anchor.href).toBe(new URL("/start?x=1", location.href).href);
      expect(anchor.querySelector("slot")!.assignedElements()).toEqual([el.querySelector("span")]);
    });

    it("leaves the link role and the tab stop to the anchor, not the host", async () => {
      const { el, internals, anchor } = await setup(`<tp-button href="/start" pressed>Continue</tp-button>`);

      expect(internals.role).toBeNull();
      expect(internals.ariaDisabled).toBeNull();
      expect(internals.ariaPressed).toBeNull();
      expect(el.hasAttribute("tabindex")).toBe(false);
      expect(focusable(el, anchor)).toBe(true);
    });

    it("focuses the anchor, not the host, on Tab-like focus", async () => {
      const { el, anchor } = await setup(`<tp-button href="/start">Continue</tp-button>`);

      anchor.focus();

      expect(el.shadowRoot!.activeElement).toBe(anchor);
      expect(document.activeElement).toBe(el);
    });

    it("is an unfocusable container without href, and the host is the button", async () => {
      const { el, internals, anchor } = await setup(`<tp-button>Save</tp-button>`);

      expect(el.mode).toBe("button");
      expect(anchor.hasAttribute("href")).toBe(false);
      expect(anchor.hasAttribute("role")).toBe(false);
      expect(focusable(el, anchor)).toBe(false);
      expect(internals.role).toBe("button");
      expect(el.getAttribute("tabindex")).toBe("0");
    });

    it("switches between button and link when href is set and removed", async () => {
      const { el, internals, anchor } = await setup(`<tp-button>Save</tp-button>`);

      el.href = "/start";
      await el.updateComplete;
      expect(internals.role).toBeNull();
      expect(anchor.getAttribute("href")).toBe("/start");

      el.href = null;
      await el.updateComplete;
      expect(internals.role).toBe("button");
      expect(el.getAttribute("tabindex")).toBe("0");
      expect(anchor.hasAttribute("href")).toBe(false);
    });

    it("passes target, rel and download to the anchor", async () => {
      const { anchor } = await setup(`<tp-button href="/report.csv" target="_blank" rel="noopener external" download="report.csv">Export</tp-button>`);

      expect(anchor.target).toBe("_blank");
      expect(anchor.rel).toBe("noopener external");
      expect(anchor.download).toBe("report.csv");
    });
  });

  describe("disabled", () => {
    it("is a disabled link without an href: not focusable, nothing to follow", async () => {
      const { el, internals, anchor } = await setup(`<tp-button href="/start" disabled>Continue</tp-button>`);

      expect(anchor.hasAttribute("href")).toBe(false);
      expect(anchor.getAttribute("role")).toBe("link");
      expect(anchor.getAttribute("aria-disabled")).toBe("true");
      expect(focusable(el, anchor)).toBe(false);
      expect(el.hasAttribute("tabindex")).toBe(false);
      expect(internals.role).toBeNull();
    });

    it("gets its href back when enabled", async () => {
      const { el, anchor } = await setup(`<tp-button href="/start" disabled>Continue</tp-button>`);

      el.disabled = false;
      await el.updateComplete;

      expect(anchor.getAttribute("href")).toBe("/start");
      expect(anchor.getAttribute("aria-disabled")).toBe("false");
    });

    it("does not navigate when clicked", async () => {
      const { anchor } = await setup(`<tp-button href="${target("disabled")}" target="nav" disabled>Continue</tp-button><iframe name="nav"></iframe>`);
      const frame = document.querySelector("iframe") as HTMLIFrameElement;

      anchor.click();
      await new Promise(resolve => setTimeout(resolve, 300));

      expect(frame.contentWindow!.location.href).toBe("about:blank");
    });
  });

  describe("navigation", () => {
    it("navigates to href in its target when the anchor is clicked", async () => {
      const { anchor } = await setup(`<tp-button href="${target("clicked")}" target="nav">Continue</tp-button><iframe name="nav"></iframe>`);
      const loaded = nextLoad("nav");

      anchor.click();

      expect(await loaded).toBe(target("clicked"));
    });

    it("covers the whole button with the link, padding and border included", async () => {
      const { el, anchor } = await setup(`<tp-button href="/start" variant="outline" style="font-size: 16px">Continue</tp-button>`);
      const box = el.getBoundingClientRect();

      expect(el.shadowRoot!.elementFromPoint(box.left + 1, box.top + 1)).toBe(anchor);
      expect(el.shadowRoot!.elementFromPoint(box.right - 1, box.bottom - 1)).toBe(anchor);
    });

    it("leaves Enter on the anchor to the browser instead of clicking the host", async () => {
      const { el, anchor } = await setup(`<tp-button href="/start">Continue</tp-button>`);
      const click = vi.spyOn(el, "click");
      const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, composed: true, cancelable: true });

      anchor.dispatchEvent(enter);

      expect(enter.defaultPrevented).toBe(false);
      expect(click).not.toHaveBeenCalled();
    });
  });

  describe("in a form", () => {
    it("neither submits nor resets the form, whatever its type", async () => {
      const { el } = await setup(
        `<form><input name="q" value="typed" /><tp-button href="${target("form")}" target="nav" type="submit">Go</tp-button><iframe name="nav"></iframe></form>`,
      );
      const form = el.closest("form")!;
      const submit = vi.spyOn(form, "requestSubmit");
      const reset = vi.spyOn(form, "reset");

      el.click();
      el.type = "reset";
      await el.updateComplete;
      el.click();

      expect(submit).not.toHaveBeenCalled();
      expect(reset).not.toHaveBeenCalled();
    });

    it("is never the form's default button for implicit submission", async () => {
      const { el } = await setup(
        `<form><input name="a" /><input name="b" /><tp-button href="/start" type="submit">Go</tp-button></form>`,
      );
      const click = vi.spyOn(el, "click");
      const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });

      document.querySelector("input")!.dispatchEvent(enter);

      expect(click).not.toHaveBeenCalled();
      expect(enter.defaultPrevented).toBe(false);
    });
  });
});
