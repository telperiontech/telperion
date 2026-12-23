import { afterEach, describe, expect, it } from "vitest";

import "./popover-element";

import type { PopoverElement } from "./popover-element";

describe("<tp-popover open>", () => {
  const setup = async (attrs = ""): Promise<PopoverElement> => {
    document.body.innerHTML = `<button id="anchor">Open</button><tp-popover target="#anchor" ${attrs}>Content</tp-popover>`;

    const pop = document.querySelector("tp-popover") as PopoverElement;
    await pop.updateComplete;

    return pop;
  };
  const toggled = (pop: PopoverElement): Promise<Event> => new Promise(resolve => pop.addEventListener("toggle", resolve, { once: true }));

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("is closed by default", async () => {
    const pop = await setup();

    expect(pop.open).toBe(false);
    expect(pop.matches(":popover-open")).toBe(false);
  });

  it("shows when written in the markup", async () => {
    const pop = await setup('mode="manual" trigger="manual" open');

    expect(pop.matches(":popover-open")).toBe(true);
  });

  it("shows and hides with the property, and reflects it", async () => {
    const pop = await setup('mode="manual" trigger="manual"');

    pop.open = true;
    await pop.updateComplete;
    expect(pop.matches(":popover-open")).toBe(true);
    expect(pop.hasAttribute("open")).toBe(true);

    pop.open = false;
    await pop.updateComplete;
    expect(pop.matches(":popover-open")).toBe(false);
    expect(pop.hasAttribute("open")).toBe(false);
  });

  it("follows a trigger that opens it", async () => {
    const pop = await setup('trigger="click"');
    const shown = toggled(pop);

    document.getElementById("anchor")!.click();
    await shown;
    await pop.updateComplete;

    expect(pop.open).toBe(true);
    expect(pop.hasAttribute("open")).toBe(true);
  });

  it("follows hidePopover()", async () => {
    const pop = await setup('mode="manual" trigger="manual" open');
    const hidden = toggled(pop);

    pop.hidePopover();
    await hidden;
    await pop.updateComplete;

    expect(pop.open).toBe(false);
  });

  it("opens once connected when open was set before", async () => {
    const pop = document.createElement("tp-popover") as PopoverElement;
    pop.mode = "manual";
    pop.trigger = "manual";
    pop.open = true;

    document.body.append(pop);
    await pop.updateComplete;

    expect(pop.matches(":popover-open")).toBe(true);
  });
});
