import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import axe from "axe-core";

import "./index";
import "../select/index";
import "../icon/index";
import { IconSets } from "../icon/icon-sets";
import type { IconElement } from "../icon/icon-element";
import type { OptionElement } from "../select/option.element";
import type { FanElement } from "./fan.element";

/** Lets the debounced value assignment and the async popover `toggle` event run. */
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
/** Waits for the trigger to take the size of the selected option: it animates for 200ms. */
const resized = () => settle(300);
/** Material Symbols-like glyphs: a viewBox above the origin, a filled circle or square in the middle. */
const GLYPHS: Record<string, string> = {
  contrast: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="M480-120q-150 0-255-105T120-480q0-150 105-255t255-105q150 0 255 105t105 255q0 150-105 255T480-120Z"/></svg>`,
  light: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="M200-760h560v560H200z"/></svg>`,
  dark: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="M240-720h480v480H240z"/></svg>`,
};
/** Icon-only options named by `aria-label`, as a theme switch has them. */
const THEMES = `
  <tp-option value="auto" aria-label="Auto (dark)"><tp-icon family="fan-spec" slug="contrast"></tp-icon></tp-option>
  <tp-option value="light" aria-label="Light"><tp-icon family="fan-spec" slug="light"></tp-icon></tp-option>
  <tp-option value="dark" aria-label="Dark"><tp-icon family="fan-spec" slug="dark"></tp-icon></tp-option>
`;
/** The WCAG A / AA rules: page-level best practices (landmarks, …) do not apply to a component. */
const WCAG = { runOnly: { type: "tag" as const, values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } };
const setup = async (markup: string) => {
  document.body.innerHTML = markup;

  const fan = document.querySelector("tp-fan") as FanElement;
  const icons = Array.from(fan.querySelectorAll<IconElement>("tp-icon"));

  await Promise.all(icons.map(icon => icon.updateComplete));
  await IconSets.load("fan-spec", "contrast");
  await fan.updateComplete;
  await resized();

  const shadow = fan.shadowRoot!;
  const trigger = shadow.querySelector<HTMLElement>("[part=trigger]")!;

  return {
    fan,
    trigger,
    option: (value: string) => fan.querySelector<OptionElement>(`tp-option[value="${value}"]`)!,
    /** The copy of the selected option in the trigger. */
    mirror: () => trigger.querySelector<OptionElement>("tp-option")!,
    open: async () => {
      fan.showPopover();
      await settle();
      await fan.updateComplete;
    },
  };
};
/** Whether the icon paints at its centre: a hit there lands on the `<use>`, not on the empty `<svg>`. */
const paintsAtCentre = (icon: IconElement) => {
  const box = icon.querySelector("svg")!.getBoundingClientRect();
  const root = icon.getRootNode() as Document | ShadowRoot;

  return root.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.localName === "use";
};

describe("<tp-fan> with icon-only options", () => {
  beforeAll(() => {
    IconSets.register("fan-spec", { resolve: slug => GLYPHS[slug] });
  });

  afterEach(() => {
    document.body.innerHTML = "";
    // Emptying the body drops the document's sprite too: load the icons again.
    IconSets.clear("fan-spec");
  });

  it("shows the selected icon in the closed trigger, 1em high", async () => {
    const { mirror } = await setup(`<tp-fan aria-label="Theme" value="auto">${THEMES}</tp-fan>`);
    const icon = mirror().querySelector<IconElement>("tp-icon")!;
    const svgs = icon.querySelectorAll("svg");
    expect(svgs).toHaveLength(1);
    expect(svgs[0].getBoundingClientRect().height).toBe(parseFloat(getComputedStyle(icon).fontSize));
    expect(paintsAtCentre(icon)).toBe(true);
  });

  describe("without errors", () => {
    /** Unhandled rejections and console errors while `run` runs and the page settles. */
    const errorsOf = async (run: () => Promise<void>) => {
      const errors: unknown[] = [];
      const onRejection = (event: PromiseRejectionEvent) => {
        errors.push(event.reason);
        event.preventDefault();
      };
      const onError = (event: ErrorEvent) => {
        errors.push(event.error ?? event.message);
        event.preventDefault();
      };
      const consoleError = vi.spyOn(console, "error").mockImplementation((...args) => errors.push(args));

      window.addEventListener("unhandledrejection", onRejection);
      window.addEventListener("error", onError);

      try {
        await run();
        await resized();
      } finally {
        window.removeEventListener("unhandledrejection", onRejection);
        window.removeEventListener("error", onError);
        consoleError.mockRestore();
      }

      return errors;
    };

    it("updates the copy of an icon in the trigger again", async () => {
      const errors = await errorsOf(async () => {
        const { mirror } = await setup(`<tp-fan aria-label="Theme" value="auto">${THEMES}</tp-fan>`);
        const icon = mirror().querySelector<IconElement>("tp-icon")!;

        icon.weight = 300;
        await icon.updateComplete;
      });

      expect(errors).toEqual([]);
    });

    it("follows a change of the selected option's content, and keeps updating the copy", async () => {
      const errors = await errorsOf(async () => {
        const { option, mirror, open } = await setup(`<tp-fan aria-label="Theme" value="auto">${THEMES}</tp-fan>`);

        option("auto").innerHTML = `<tp-icon family="fan-spec" slug="dark"></tp-icon>`;
        await resized();

        expect(mirror().querySelector<IconElement>("tp-icon")!.slug).toBe("dark");

        // Opening moves the active option: the copy updates again.
        await open();
        await mirror().updateComplete;
      });

      expect(errors).toEqual([]);
    });

    it("takes family and slug set after the fan rendered, as a framework binding does", async () => {
      const errors = await errorsOf(async () => {
        document.body.innerHTML = `
          <tp-fan aria-label="Theme" value="auto">
            <tp-option value="auto" aria-label="Auto"><tp-icon></tp-icon></tp-option>
            <tp-option value="light" aria-label="Light"><tp-icon></tp-icon></tp-option>
          </tp-fan>`;

        const fan = document.querySelector("tp-fan") as FanElement;

        await fan.updateComplete;
        await settle();

        fan.querySelectorAll("tp-icon").forEach((icon, index) => {
          icon.setAttribute("family", "fan-spec");
          icon.setAttribute("slug", ["contrast", "light"][index]);
        });
        await resized();

        const copy = fan.shadowRoot!.querySelector<IconElement>("[part=trigger] tp-icon")!;

        expect(copy.slug).toBe("contrast");
        expect(paintsAtCentre(copy)).toBe(true);

        copy.weight = 300;
        await copy.updateComplete;
      });

      expect(errors).toEqual([]);
    });
  });

  it("is as large as the option in the strip", async () => {
    const { trigger, option, mirror } = await setup(`<tp-fan aria-label="Theme" value="light">${THEMES}</tp-fan>`);

    expect(mirror().getBoundingClientRect().width).toBe(option("light").getBoundingClientRect().width);
    expect(mirror().getBoundingClientRect().height).toBe(option("light").getBoundingClientRect().height);
    expect(trigger.scrollWidth).toBe(trigger.clientWidth);
  });

  it("follows the selection", async () => {
    const { fan, mirror } = await setup(`<tp-fan aria-label="Theme" value="auto">${THEMES}</tp-fan>`);

    fan.value = "dark";
    await settle();
    await fan.updateComplete;
    await resized();

    const icon = mirror().querySelector<IconElement>("tp-icon")!;
    expect(icon.slug).toBe("dark");
    expect(paintsAtCentre(icon)).toBe(true);
  });

  it("names the options by aria-label, and the copy in the trigger as an image of that name", async () => {
    const { option, mirror } = await setup(`<tp-fan aria-label="Theme" value="auto">${THEMES}</tp-fan>`);

    expect(option("auto").getAttribute("role")).toBe("option");
    expect(option("auto").getAttribute("aria-label")).toBe("Auto (dark)");
    expect(mirror().getAttribute("role")).toBe("img");
    expect(mirror().internals.role).toBe("img");
    expect(mirror().getAttribute("aria-label")).toBe("Auto (dark)");
  });

  it("keeps a copy without aria-label free of any role", async () => {
    const { mirror } = await setup(`<tp-fan aria-label="Size"><tp-option value="s">S</tp-option></tp-fan>`);

    expect(mirror().hasAttribute("role")).toBe(false);
    expect(mirror().internals.role).toBe(null);
  });

  it("has no WCAG violations, closed or open", async () => {
    const { fan, open } = await setup(`<main><tp-fan aria-label="Theme" value="auto">${THEMES}</tp-fan></main>`);

    expect((await axe.run(fan, WCAG)).violations).toEqual([]);

    await open();

    expect((await axe.run(fan, WCAG)).violations).toEqual([]);
    // axe waits on timers, which WebKit's test frame slows down to a second.
  }, 20_000);
});
