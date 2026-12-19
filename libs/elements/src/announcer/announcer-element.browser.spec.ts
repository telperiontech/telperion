import { afterEach, describe, expect, it } from "vitest";

import "./announcer-element";
import type { AnnouncerElement } from "./announcer-element";

describe("tp-announcer", () => {
  const mount = async (attributes = "") => {
    document.body.innerHTML = `<tp-announcer ${attributes}></tp-announcer>`;

    const element = document.querySelector("tp-announcer") as AnnouncerElement;
    await element.updateComplete;

    return element;
  };
  /** The node of the current announcement, if any */
  const said = (element: AnnouncerElement) => element.shadowRoot!.querySelector("[part=message]");

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("is a polite, atomic status region", async () => {
    const element = await mount();

    expect(element.getAttribute("role")).toBe("status");
    expect(element.getAttribute("aria-live")).toBe("polite");
    expect(element.getAttribute("aria-atomic")).toBe("true");
  });

  it("keeps the live region attributes the page gave it", async () => {
    const element = await mount('aria-live="assertive"');

    expect(element.getAttribute("aria-live")).toBe("assertive");
    expect(element.getAttribute("role")).toBe("status");
  });

  it("says nothing until it is given an announcement", async () => {
    expect(said(await mount())).toBeNull();
  });

  it("says each announcement as a new node, also the same text again", async () => {
    const element = await mount();

    element.announce("Saved");
    await element.updateComplete;

    const first = said(element);

    element.announce("Saved");
    await element.updateComplete;

    expect(said(element)?.textContent).toBe("Saved");
    expect(said(element)).not.toBe(first);
    expect(element.shadowRoot!.querySelectorAll("[part=message]")).toHaveLength(1);
  });

  it("says every new message", async () => {
    const element = await mount('message="3 results"');

    expect(said(element)?.textContent).toBe("3 results");

    element.message = "4 results";
    await element.updateComplete;

    expect(said(element)?.textContent).toBe("4 results");
  });

  it("is visually hidden unless visible", async () => {
    const hidden = await mount();

    expect(hidden.getBoundingClientRect().width).toBe(1);

    hidden.visible = true;
    hidden.announce("Shown");
    await hidden.updateComplete;

    expect(hidden.getBoundingClientRect().width).toBeGreaterThan(1);
  });
});
