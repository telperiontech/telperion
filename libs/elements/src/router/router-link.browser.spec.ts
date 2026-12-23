import { afterEach, describe, expect, it, vi } from "vitest";

import { getHistoryByType, type HistoryType } from "./history";
import "./index";
import type { RouterLinkElement } from "./router-link-element";

describe("<tp-router-link>", () => {
  const MEMORY: HistoryType = "memory:router-link";
  const browser = getHistoryByType("browser");
  const start = browser.location;
  const setup = async (markup: string): Promise<{ link: RouterLinkElement; anchor: HTMLAnchorElement }> => {
    document.body.innerHTML = markup;

    const link = document.querySelector("tp-router-link")!;
    await link.updateComplete;

    return { link, anchor: link.shadowRoot!.querySelector("a")! };
  };
  /** Clicks `target`; whether the browser would still follow the anchor, which is stopped here. */
  const click = (target: Element, init: MouseEventInit = {}): boolean => {
    const left = vi.fn((event: Event) => {
      const followed = !event.defaultPrevented;
      event.preventDefault();

      return followed;
    });

    window.addEventListener("click", left, { once: true });
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, ...init }));

    return left.mock.results[0]!.value as boolean;
  };
  const press = (target: Element, init: KeyboardEventInit = {}) =>
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, composed: true, ...init }));

  afterEach(() => {
    document.body.replaceChildren();
    browser.replace(start);
    getHistoryByType(MEMORY).push("/");
    vi.restoreAllMocks();
  });

  describe("anchor", () => {
    it("wraps the content in a real, focusable link with the URL", async () => {
      const { link, anchor } = await setup(`<tp-router-link to="/about?tab=1#team"><span>About</span></tp-router-link>`);

      expect(anchor.matches(":any-link")).toBe(true);
      expect(anchor.href).toBe(new URL("/about?tab=1#team", location.href).href);
      expect(anchor.querySelector("slot")!.assignedElements()).toEqual([link.querySelector("span")]);

      anchor.focus();
      expect(link.shadowRoot!.activeElement).toBe(anchor);
    });

    it("has the hash URL with a hash history", async () => {
      const { anchor } = await setup(`<tp-router-link to="/about" history="hash">About</tp-router-link>`);

      expect(new URL(anchor.href).hash).toBe("#/about");
    });

    it.each([
      ["./42", "/users/42"],
      ["./42?edit=/a/b#top", "/users/42?edit=/a/b#top"],
      ["..", "/"],
      ["../teams", "/teams"],
      ["/users//42/", "/users/42/"],
    ])("resolves %s from /users?page=2#list to %s", async (to, path) => {
      browser.push("/users?page=2#list");

      const { anchor } = await setup(`<tp-router-link to="${to}">Link</tp-router-link>`);

      expect(anchor.getAttribute("href")).toBe(path);
    });

    it("follows the location with a relative path", async () => {
      browser.push("/users");

      const { link, anchor } = await setup(`<tp-router-link to="./edit">Edit</tp-router-link>`);

      browser.push("/teams");
      await link.updateComplete;

      expect(anchor.getAttribute("href")).toBe("/teams/edit");
    });

    it.each([
      `to="back"`,
      `to="forward"`,
      `to="/about" history="${MEMORY}"`,
    ])("has no URL but is a focusable link with %s", async attributes => {
      const { link, anchor } = await setup(`<tp-router-link ${attributes}>Go</tp-router-link>`);

      expect(anchor.hasAttribute("href")).toBe(false);
      expect(anchor.getAttribute("role")).toBe("link");

      anchor.focus();
      expect(link.shadowRoot!.activeElement).toBe(anchor);
    });
  });

  describe("navigation", () => {
    it("pushes the path on a plain click, without a page load", async () => {
      const { anchor } = await setup(`<tp-router-link to="/about?tab=1">About</tp-router-link>`);

      expect(click(anchor)).toBe(false);
      expect(location.pathname + location.search).toBe("/about?tab=1");
    });

    it.each(["ctrlKey", "metaKey", "shiftKey", "altKey"])("leaves a click with %s to the browser", async key => {
      const { anchor } = await setup(`<tp-router-link to="/about">About</tp-router-link>`);

      expect(click(anchor, { [key]: true })).toBe(true);
      expect(location.pathname).toBe(start.pathname);
    });

    it("does not navigate when a listener on the content cancelled the click", async () => {
      const { link } = await setup(`<tp-router-link to="/about"><span>About</span></tp-router-link>`);
      const content = link.querySelector("span")!;

      content.addEventListener("click", event => event.preventDefault());
      click(content);

      expect(location.pathname).toBe(start.pathname);
    });

    it("goes back and forward", async () => {
      const back = vi.spyOn(browser, "back").mockReturnValue();
      const forward = vi.spyOn(browser, "forward").mockReturnValue();

      click((await setup(`<tp-router-link to="back">Back</tp-router-link>`)).anchor);
      expect(back).toHaveBeenCalledTimes(1);

      press((await setup(`<tp-router-link to="forward">Forward</tp-router-link>`)).anchor);
      expect(forward).toHaveBeenCalledTimes(1);
    });

    it("follows Enter once per press without a URL", async () => {
      const { anchor } = await setup(`<tp-router-link to="./a" history="${MEMORY}">A</tp-router-link>`);

      press(anchor);
      press(anchor, { repeat: true });

      expect(getHistoryByType(MEMORY).location.pathname).toBe("/a");
    });
  });

  describe("active", () => {
    it.each([
      ["/users?page=1", "/users?page=2"],
      ["/caf\u00e9", "/caf%C3%A9"],
      ["/a(b)", "/a(b)"],
    ])("is active with to=%s on %s", async (to, current) => {
      browser.push(current);

      const { link } = await setup(`<tp-router-link to="${to}">Link</tp-router-link>`);

      expect(link.active).toBe(true);
    });

    it.each(["back", "/user", "./edit"])("is not active with to=%s on /users", async to => {
      browser.push("/users");

      const { link } = await setup(`<tp-router-link to="${to}">Link</tp-router-link>`);

      expect(link.active).toBe(false);
    });
  });

  describe("look", () => {
    it("inherits color and decoration from the element", async () => {
      const { anchor } = await setup(`<tp-router-link to="/a" style="color: rgb(1 2 3); text-decoration: none">A</tp-router-link>`);

      expect(getComputedStyle(anchor).color).toBe("rgb(1, 2, 3)");
      expect(getComputedStyle(anchor).textDecorationLine).toBe("none");
    });

    it("lays the content out as the element's own", async () => {
      const { link } = await setup(
        `<tp-router-link to="/a" style="display: flex; gap: 10px; width: 300px; justify-content: space-between"><i style="width: 20px">1</i><i style="width: 20px">2</i></tp-router-link>`,
      );
      const [first, second] = [...link.children].map(child => child.getBoundingClientRect());

      expect(first!.left).toBeCloseTo(link.getBoundingClientRect().left, 0);
      expect(second!.right).toBeCloseTo(link.getBoundingClientRect().right, 0);
      expect(second!.top).toBeCloseTo(first!.top, 0);
    });

    it("is the link on its padding too, and leaves the content on top", async () => {
      const { link, anchor } = await setup(`<tp-router-link to="/a" style="display: inline-block; padding: 20px"><span>Text</span></tp-router-link>`);
      const box = link.getBoundingClientRect();
      const text = link.querySelector("span")!.getBoundingClientRect();

      expect(link.shadowRoot!.elementFromPoint(box.left + 5, box.top + 5)).toBe(anchor);
      expect(document.elementFromPoint(text.left + 5, text.top + 5)).toBe(link.querySelector("span"));
    });
  });
});
