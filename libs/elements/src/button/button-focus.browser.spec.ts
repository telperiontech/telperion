import { afterEach, describe, expect, it } from "vitest";

import "../dialog/dialog-element";
import "./button.element";

import type { DialogElement } from "../dialog/dialog-element";
import type { ButtonElement } from "./button.element";

/**
 * A `<tp-button>` can take the focus as soon as it is in the document, before its first render
 * (a microtask later): its host semantics are applied on connect, not only after an update.
 */
describe("<tp-button> focus before the first render", () => {
  /** Puts `markup` in the body and returns its `tp-button`, without waiting for any update. */
  const insert = (markup: string): ButtonElement => {
    document.body.innerHTML = markup;

    return document.querySelector("tp-button") as ButtonElement;
  };

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("is in the tab order as soon as it is connected", () => {
    const el = insert(`<tp-button>Edit</tp-button>`);

    expect(el.getAttribute("tabindex")).toBe("0");
  });

  it("takes the focus from focus() right after it is rendered", () => {
    const el = insert(`<tp-button>Edit</tp-button>`);

    el.focus();

    expect(document.activeElement).toBe(el);
  });

  it("takes the focus right after it is created and appended by script", () => {
    const el = document.createElement("tp-button") as ButtonElement;
    el.textContent = "Edit";
    document.body.append(el);

    el.focus();

    expect(document.activeElement).toBe(el);
  });

  it("is out of the tab order on connect while disabled", () => {
    const el = insert(`<tp-button disabled>Edit</tp-button>`);

    expect(el.getAttribute("tabindex")).toBe("-1");
  });

  it("leaves the tab order to its anchor on connect with href", () => {
    const el = insert(`<tp-button href="#next">Next</tp-button>`);

    expect(el.hasAttribute("tabindex")).toBe(false);
  });

  it("keeps the same semantics after its first render", async () => {
    const el = insert(`<tp-button>Edit</tp-button>`);
    await el.updateComplete;

    expect(el.getAttribute("tabindex")).toBe("0");

    el.disabled = true;
    await el.updateComplete;

    expect(el.getAttribute("tabindex")).toBe("-1");
  });
});

/**
 * WebKit does not move the focus to an `[autofocus]` element slotted into `<tp-dialog>` at all,
 * a native `<button autofocus>` included (its dialog focusing steps do not reach the slotted light
 * DOM), so there is nothing of `<tp-button>`'s to check there.
 */
const slottedAutofocus = !/AppleWebKit/.test(navigator.userAgent) || /Chrome/.test(navigator.userAgent);

describe.runIf(slottedAutofocus)("<tp-button autofocus> in <tp-dialog>", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("takes the focus when the dialog is rendered open together with it", async () => {
    document.body.innerHTML = `<tp-dialog open><p>Delete?</p><tp-button>Delete</tp-button><tp-button autofocus>Cancel</tp-button></tp-dialog>`;

    const dialog = document.querySelector("tp-dialog") as DialogElement;
    await dialog.updateComplete;

    expect(document.activeElement).toBe(document.querySelector("tp-button[autofocus]"));
  });

  it("takes the focus when its content is added and the dialog opened in the same task", async () => {
    document.body.innerHTML = `<tp-dialog></tp-dialog>`;

    const dialog = document.querySelector("tp-dialog") as DialogElement;
    await dialog.updateComplete;

    dialog.innerHTML = `<tp-button>Delete</tp-button><tp-button autofocus>Cancel</tp-button>`;
    dialog.open = true;
    await dialog.updateComplete;

    expect(document.activeElement).toBe(dialog.querySelector("tp-button[autofocus]"));
  });
});
