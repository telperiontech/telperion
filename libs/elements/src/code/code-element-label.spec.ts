import { afterEach, describe, expect, it, vi } from "vitest";

import type { CodeElement } from "./code-element";

import "./code-element";

async function mount(markup: string): Promise<CodeElement> {
  document.body.innerHTML = markup;

  const element = document.querySelector("tp-code") as CodeElement;

  await element.updateComplete;
  await element.highlightComplete;
  await element.updateComplete;

  return element;
}

/** Waits for the element to see a change of its children. */
async function childrenSynced(element: CodeElement): Promise<void> {
  await new Promise(resolve => setTimeout(resolve));
  await element.updateComplete;
}

const header = (element: CodeElement) => element.shadowRoot!.querySelector("[part='header']");
const slot = (element: CodeElement) => element.shadowRoot!.querySelector<HTMLSlotElement>("slot[name='label']");

describe("<tp-code> label", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it.each([
    `<tp-code variant="block" copyable>x</tp-code>`,
    `<tp-code variant="block" copyable label="">x</tp-code>`,
  ])("has no header without a label, and keeps the copy button over the code: %s", async markup => {
    const element = await mount(markup);

    expect(header(element)).toBeNull();
    expect(element.shadowRoot!.querySelector("figure")).toBeNull();
    expect(element.shadowRoot!.querySelector("pre + tp-copy")).not.toBeNull();
  });

  it("shows the attribute above the code, with the copy button next to it", async () => {
    const element = await mount(`<tp-code variant="block" copyable label="server.ts">x</tp-code>`);

    expect(slot(element)!.textContent).toBe("server.ts");
    expect(header(element)!.querySelector("tp-copy[part='copy-button']")).not.toBeNull();
    expect(element.shadowRoot!.querySelectorAll("tp-copy")).toHaveLength(1);
    expect(element.shadowRoot!.querySelector("[part='header'] + pre")).not.toBeNull();
  });

  it("names the code by its label", async () => {
    const element = await mount(`<tp-code variant="block" label="server.ts">x</tp-code>`);
    const figure = element.shadowRoot!.querySelector("figure")!;

    expect(element.shadowRoot!.getElementById(figure.getAttribute("aria-labelledby")!)!.textContent).toBe("server.ts");
  });

  it("shows markup from the slot instead of the attribute, and keeps it out of the code", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

    const element = await mount(`
      <tp-code variant="block" copyable label="fallback">
        <div slot="label"><b>server.ts</b> new</div>
        <pre>if (ok) {\n  done();\n}</pre>
      </tp-code>
    `);

    expect(slot(element)!.assignedElements()).toEqual([element.querySelector("[slot='label']")]);
    expect(element.source).toBe("if (ok) {\n  done();\n}");

    await element.copy();
    expect(writeText).toHaveBeenCalledWith("if (ok) {\n  done();\n}");
  });

  it("leaves the label out of code that is plain text or a <template>", async () => {
    const text = await mount(`<tp-code variant="block"><div slot="label">a.ts</div>\n  one\n    two\n</tp-code>`);
    expect(text.source).toBe("one\n  two");

    const template = await mount(`<tp-code variant="block"><div slot="label">a.html</div><template><b>x</b></template></tp-code>`);
    expect(template.source).toBe("<b>x</b>");
  });

  it("does not read comments as code", async () => {
    const element = await mount(`<tp-code variant="block"><!---->x<!--ngIf--></tp-code>`);

    expect(element.source).toBe("x");
  });

  it("follows a label that is added, changed and removed", async () => {
    const element = await mount(`<tp-code variant="block">x</tp-code>`);
    const label = Object.assign(document.createElement("div"), { slot: "label", textContent: "a.ts" });

    element.prepend(label);
    await childrenSynced(element);
    expect(header(element)).not.toBeNull();
    expect(element.source).toBe("x");

    label.remove();
    await childrenSynced(element);
    expect(header(element)).toBeNull();

    element.label = "b.ts";
    await element.updateComplete;
    expect(slot(element)!.textContent).toBe("b.ts");
  });

  it("has no label inline", async () => {
    const element = await mount(`<tp-code label="a.ts">x</tp-code>`);

    expect(header(element)).toBeNull();
  });
});
