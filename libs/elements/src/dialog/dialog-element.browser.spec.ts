import { afterEach, describe, expect, it, vi } from "vitest";

import { DialogElement, type DialogCloseEventDetail } from "./dialog-element";

describe("<tp-dialog>", () => {
  const setup = async (markup = `<tp-dialog><p>Hello</p></tp-dialog>`): Promise<DialogElement> => {
    document.body.innerHTML = markup;

    const el = document.querySelector("tp-dialog") as DialogElement;
    await el.updateComplete;

    return el;
  };
  const nativeDialog = (el: DialogElement): HTMLDialogElement => el.shadowRoot!.querySelector("dialog")!;
  const closeEvents = (el: DialogElement): Array<CustomEvent<DialogCloseEventDetail>> => {
    const events: Array<CustomEvent<DialogCloseEventDetail>> = [];
    el.addEventListener("tp-dialog-close", event => events.push(event));

    return events;
  };
  /** The native `close` event is queued as a task after `close()`. */
  const nextTask = (): Promise<void> => new Promise(resolve => setTimeout(resolve));

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("registers the custom element", () => {
    expect(customElements.get("tp-dialog")).toBe(DialogElement);
  });

  it("is closed by default", async () => {
    const el = await setup();
    expect(el.open).toBe(false);
    expect(nativeDialog(el).open).toBe(false);
  });

  it("shows the native dialog as a modal while open", async () => {
    const el = await setup(`<tp-dialog open><p>Hello</p></tp-dialog>`);
    expect(nativeDialog(el).open).toBe(true);
    expect(nativeDialog(el).matches(":modal")).toBe(true);
  });

  it("follows the open property both ways and reflects it", async () => {
    const el = await setup();

    el.open = true;
    await el.updateComplete;
    expect(nativeDialog(el).matches(":modal")).toBe(true);
    expect(el.hasAttribute("open")).toBe(true);

    el.open = false;
    await el.updateComplete;
    expect(nativeDialog(el).open).toBe(false);
    expect(el.hasAttribute("open")).toBe(false);
  });

  it("does not fire tp-dialog-close when open is set to false from outside", async () => {
    const el = await setup(`<tp-dialog open><p>Hello</p></tp-dialog>`);
    const events = closeEvents(el);

    el.open = false;
    await el.updateComplete;
    await nextTask();

    expect(nativeDialog(el).open).toBe(false);
    expect(events).toHaveLength(0);
  });

  // Trusted Esc / backdrop input cannot be sent from vitest 1.x browser mode (no userEvent), so the
  // native dialog is closed the way the browser does it: requestClose() is the Esc close request
  // (cancel, then close), and a plain native close stands in for light dismiss.
  it("on a close request (Esc), sets open=false and fires tp-dialog-close", async () => {
    const el = await setup(`<tp-dialog open><button>Focus</button></tp-dialog>`);
    const events = closeEvents(el);
    const cancel = vi.fn();
    nativeDialog(el).addEventListener("cancel", cancel);

    nativeDialog(el).requestClose();
    await vi.waitFor(() => expect(events).toHaveLength(1));

    expect(cancel).toHaveBeenCalled();
    expect(el.open).toBe(false);
    expect(el.hasAttribute("open")).toBe(false);
    expect(events[0].detail.returnValue).toBe("");
    expect(events[0].bubbles).toBe(true);
    expect(events[0].composed).toBe(true);
  });

  it("on any other native close (light dismiss), sets open=false and fires tp-dialog-close", async () => {
    const el = await setup(`<tp-dialog open closedby="any"><p>Hello</p></tp-dialog>`);
    const events = closeEvents(el);

    nativeDialog(el).close();
    await vi.waitFor(() => expect(events).toHaveLength(1));

    expect(el.open).toBe(false);
    expect(events[0].detail.returnValue).toBe("");
  });

  it("can be reopened after the user closed it", async () => {
    const el = await setup(`<tp-dialog open><p>Hello</p></tp-dialog>`);
    const events = closeEvents(el);

    nativeDialog(el).requestClose();
    await vi.waitFor(() => expect(events).toHaveLength(1));
    el.open = true;
    await el.updateComplete;

    expect(nativeDialog(el).matches(":modal")).toBe(true);
  });

  it("forwards closedby to the native dialog (closerequest by default)", async () => {
    const el = await setup();
    expect(nativeDialog(el).getAttribute("closedby")).toBe("closerequest");

    el.closedby = "any";
    await el.updateComplete;
    expect(nativeDialog(el).getAttribute("closedby")).toBe("any");
  });

  it("forwards label as the dialog's aria-label", async () => {
    const el = await setup(`<tp-dialog label="Delete item"></tp-dialog>`);
    expect(nativeDialog(el).getAttribute("aria-label")).toBe("Delete item");
  });

  it("resets returnValue when it opens again", async () => {
    const el = await setup(`<tp-dialog open><p>Hello</p></tp-dialog>`);
    nativeDialog(el).returnValue = "stale";

    el.open = false;
    await el.updateComplete;
    el.open = true;
    await el.updateComplete;

    expect(el.returnValue).toBe("");
  });
});
