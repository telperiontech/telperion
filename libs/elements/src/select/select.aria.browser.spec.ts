import { afterEach, describe, expect, it } from "vitest";
import axe from "axe-core";

import "./index";
import type { SelectElement } from "./select.element";
import type { OptionElement } from "./option.element";

/** Lets the debounced value assignment and the async popover `toggle` event run. */
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));

const setup = async (markup: string) => {
  document.body.innerHTML = markup;
  const select = document.querySelector("tp-select") as SelectElement;
  await select.updateComplete;
  await settle();

  const shadow = select.shadowRoot!;
  return {
    select,
    combobox: shadow.querySelector<HTMLElement>("[role=combobox]")!,
    listbox: shadow.querySelector<HTMLElement>("[role=listbox]")!,
    option: (value: string) => select.querySelector<OptionElement>(`tp-option[value="${value}"]`)!,
    open: async () => {
      select.showPopover();
      await settle();
      await select.updateComplete;
    },
  };
};

const FRUITS = `
  <tp-option value="apple">Apple</tp-option>
  <tp-option value="banana">Banana</tp-option>
  <tp-option value="cherry" disabled>Cherry</tp-option>
`;

/** The WCAG A / AA rules: page-level best practices (landmarks, …) do not apply to a component. */
const WCAG = { runOnly: { type: "tag" as const, values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } };

describe("<tp-select> accessibility", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  describe("roles and states", () => {
    it("makes the trigger a collapsed combobox that controls the listbox", async () => {
      const { combobox, listbox } = await setup(`<tp-select aria-label="Fruit">${FRUITS}</tp-select>`);

      expect(combobox.getAttribute("aria-haspopup")).toBe("listbox");
      expect(combobox.getAttribute("aria-expanded")).toBe("false");
      expect(combobox.getAttribute("aria-controls")).toBe(listbox.id);
      expect(combobox.tabIndex).toBe(0);
      expect(listbox.hasAttribute("aria-multiselectable")).toBe(false);
    });

    it("expands while open and points at the active option", async () => {
      const { select, combobox, option, open } = await setup(`<tp-select aria-label="Fruit" value="banana">${FRUITS}</tp-select>`);

      await open();

      expect(select.open).toBe(true);
      expect(combobox.getAttribute("aria-expanded")).toBe("true");
      expect(combobox.ariaActiveDescendantElement).toBe(option("banana"));
    });

    it("gives every option role, aria-selected and aria-disabled through ElementInternals", async () => {
      const { option } = await setup(`<tp-select aria-label="Fruit" value="apple">${FRUITS}</tp-select>`);

      expect(option("apple").internals.role).toBe("option");
      expect(option("apple").getAttribute("role")).toBe("option");
      expect(option("apple").internals.ariaSelected).toBe("true");
      expect(option("banana").internals.ariaSelected).toBe("false");
      expect(option("cherry").internals.ariaDisabled).toBe("true");
      expect(option("banana").internals.ariaDisabled).toBe(null);
      // Nothing else lands in the light DOM
      expect(option("apple").hasAttribute("aria-selected")).toBe(false);
      expect(option("cherry").hasAttribute("aria-disabled")).toBe(false);
    });

    it("keeps an author's own role on an option", async () => {
      const { option } = await setup(`<tp-select aria-label="Fruit"><tp-option value="a" role="menuitem">A</tp-option></tp-select>`);

      expect(option("a").getAttribute("role")).toBe("menuitem");
    });

    it("marks the listbox multiselectable when max > 1", async () => {
      const { listbox } = await setup(`<tp-select aria-label="Fruit" max="2">${FRUITS}</tp-select>`);

      expect(listbox.getAttribute("aria-multiselectable")).toBe("true");
    });

    it("mirrors disabled and required on the combobox, and takes a disabled one out of the tab order", async () => {
      const { combobox } = await setup(`<tp-select aria-label="Fruit" disabled required>${FRUITS}</tp-select>`);

      expect(combobox.getAttribute("aria-disabled")).toBe("true");
      expect(combobox.getAttribute("aria-required")).toBe("true");
      expect(combobox.hasAttribute("tabindex")).toBe(false);
    });

    it("hides the caret and keeps the selected value mirrors out of the options", async () => {
      const { select, combobox } = await setup(`<tp-select aria-label="Fruit" value="apple">${FRUITS}</tp-select>`);

      expect(combobox.querySelector("[part=indicator]")!.getAttribute("aria-hidden")).toBe("true");
      const mirror = combobox.querySelector("tp-option")!;
      expect(mirror.textContent).toBe("Apple");
      expect(mirror.hasAttribute("role")).toBe(false);
      expect(select.querySelectorAll("[role=option]")).toHaveLength(3);
    });
  });

  describe("labelling", () => {
    it("is named by <label for>", async () => {
      const { combobox, listbox } = await setup(`<label for="fruit">Fruit</label><tp-select id="fruit">${FRUITS}</tp-select>`);

      expect(combobox.getAttribute("aria-label")).toBe("Fruit");
      expect(listbox.getAttribute("aria-label")).toBe("Fruit");
    });

    it("is named by a wrapping <label>, without the text of its options", async () => {
      const { combobox } = await setup(`<label>Fruit <tp-select>${FRUITS}</tp-select></label>`);

      expect(combobox.getAttribute("aria-label")).toBe("Fruit");
    });

    it("focuses the combobox when its label is clicked", async () => {
      const { combobox } = await setup(`<label for="fruit">Fruit</label><tp-select id="fruit">${FRUITS}</tp-select>`);

      document.querySelector("label")!.click();

      expect(combobox.matches(":focus")).toBe(true);
    });

    it("forwards aria-label on the host", async () => {
      const { select, combobox } = await setup(`<label for="fruit">Ignored</label><tp-select id="fruit" aria-label="Fruit">${FRUITS}</tp-select>`);

      expect(combobox.getAttribute("aria-label")).toBe("Fruit");

      select.setAttribute("aria-label", "Snack");
      await select.updateComplete;
      expect(combobox.getAttribute("aria-label")).toBe("Snack");
    });

    it("forwards aria-labelledby on the host, ahead of aria-label", async () => {
      const { combobox } = await setup(`
        <h2 id="a">Pick</h2><span id="b">a fruit</span>
        <tp-select aria-labelledby="a b" aria-label="Ignored">${FRUITS}</tp-select>`);

      expect(combobox.getAttribute("aria-label")).toBe("Pick a fruit");
    });

    it("forwards aria-describedby on the host", async () => {
      const { combobox } = await setup(`<p id="hint">Pick one</p><tp-select aria-label="Fruit" aria-describedby="hint">${FRUITS}</tp-select>`);

      expect(combobox.ariaDescribedByElements).toEqual([document.getElementById("hint")]);
    });

    it("renders while detached, resolving aria-labelledby and aria-describedby in its own subtree", async () => {
      const { select, combobox } = await setup(`
        <div id="picker">
          <span id="label">Fruit</span><p id="hint">Pick one</p>
          <tp-select aria-labelledby="label" aria-describedby="hint">${FRUITS}</tp-select>
        </div>`);
      const picker = document.getElementById("picker")!;

      picker.remove();
      select.setAttribute("aria-labelledby", "label hint");
      await select.updateComplete;

      expect(combobox.getAttribute("aria-label")).toBe("Fruit Pick one");
      expect(combobox.ariaDescribedByElements).toEqual([picker.querySelector("#hint")]);
    });

    it("renders while detached when the referenced ids are outside its subtree", async () => {
      const { select, combobox } = await setup(`
        <span id="label">Fruit</span><p id="hint">Pick one</p>
        <tp-select aria-labelledby="label" aria-describedby="hint">${FRUITS}</tp-select>`);

      select.remove();
      select.requestUpdate();
      await select.updateComplete;

      expect(combobox.hasAttribute("aria-label")).toBe(false);
      expect(combobox.ariaDescribedByElements ?? []).toEqual([]);
    });

    it("resolves ids that need escaping", async () => {
      const { combobox } = await setup(`<span id="a.b:1">Fruit</span><tp-select aria-labelledby="a.b:1">${FRUITS}</tp-select>`);

      expect(combobox.getAttribute("aria-label")).toBe("Fruit");
    });

    it("has no aria-invalid by default", async () => {
      const { combobox } = await setup(`<tp-select aria-label="Fruit">${FRUITS}</tp-select>`);

      expect(combobox.hasAttribute("aria-invalid")).toBe(false);
    });

    it("forwards aria-invalid on the host", async () => {
      const { select, combobox } = await setup(`<tp-select aria-label="Fruit" aria-invalid="true">${FRUITS}</tp-select>`);

      expect(combobox.getAttribute("aria-invalid")).toBe("true");

      select.removeAttribute("aria-invalid");
      await select.updateComplete;

      expect(combobox.hasAttribute("aria-invalid")).toBe(false);
    });
  });

  describe("axe-core", () => {
    const violations = async () => (await axe.run(document.body, WCAG)).violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(node => node.target) }));

    for (const [kind, attrs] of [["single", ""], ["multi", 'max="2"']] as const) {
      it(`passes closed and open (${kind}-select)`, async () => {
        const { open } = await setup(`<main><label for="fruit">Fruit</label><tp-select id="fruit" value="apple" ${attrs}>${FRUITS}</tp-select></main>`);

        expect(await violations()).toEqual([]);

        await open();
        expect(await violations()).toEqual([]);
      });
    }
  });
});
