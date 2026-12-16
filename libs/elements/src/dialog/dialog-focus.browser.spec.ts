import { afterEach, describe, expect, it, vi } from "vitest";

import "./dialog-element";

import type { DialogElement } from "./dialog-element";

describe("<tp-dialog> focus return", () => {
  const nativeDialog = (el: DialogElement): HTMLDialogElement => el.shadowRoot!.querySelector("dialog")!;
  /**
   * The native `close` event, where `<tp-dialog>` gives the focus back (its listener was added
   * first, so it has run when this one resolves). It is queued as a task after `close()`, sometimes
   * after a timer task.
   */
  const closed = (el: DialogElement): Promise<unknown> =>
    new Promise(resolve => nativeDialog(el).addEventListener("close", resolve, { once: true }));
  const setup = async (opener: string): Promise<DialogElement> => {
    document.body.innerHTML = `${opener}<tp-dialog><button id="inside">Inside</button></tp-dialog>`;

    const el = document.querySelector("tp-dialog") as DialogElement;
    await el.updateComplete;

    return el;
  };
  /** An iframe whose own input has the focus, so the iframe element is this document's `activeElement`. */
  const focusInFrame = async (): Promise<HTMLIFrameElement> => {
    const frame = document.querySelector("iframe")!;
    await new Promise(resolve => frame.addEventListener("load", resolve, { once: true }));

    frame.contentDocument!.querySelector("input")!.focus();
    expect(document.activeElement).toBe(frame);

    return frame;
  };
  const open = async (el: DialogElement): Promise<void> => {
    el.open = true;
    await el.updateComplete;
    document.getElementById("inside")!.focus();
  };
  const iframe = `<iframe srcdoc="<input>"></iframe>`;

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("focuses the iframe that had the focus again after open is set to false", async () => {
    const el = await setup(iframe);
    const frame = await focusInFrame();

    await open(el);

    const close = closed(el);
    el.open = false;
    await el.updateComplete;
    await close;

    expect(document.activeElement).toBe(frame);
  });

  it("focuses the iframe again after the user closes the dialog", async () => {
    const el = await setup(iframe);
    const frame = await focusInFrame();

    await open(el);

    const close = closed(el);
    nativeDialog(el).requestClose();
    await close;

    expect(el.open).toBe(false);
    expect(document.activeElement).toBe(frame);
  });

  it("leaves the native focus return for a normal element", async () => {
    const el = await setup(`<button id="opener">Open</button>`);
    const opener = document.getElementById("opener")!;
    opener.focus();

    await open(el);

    const close = closed(el);
    el.open = false;
    await el.updateComplete;
    await close;

    expect(document.activeElement).toBe(opener);
  });

  it("does not focus an opener that is no longer connected", async () => {
    const el = await setup(iframe);
    const frame = await focusInFrame();

    await open(el);

    const focus = vi.spyOn(frame, "focus");
    frame.remove();

    const close = closed(el);
    el.open = false;
    await el.updateComplete;
    await close;

    expect(focus).not.toHaveBeenCalled();
  });

  it("does not take the focus from an element that took it after the close", async () => {
    const el = await setup(`${iframe}<button id="other">Other</button>`);
    await focusInFrame();

    const other = document.getElementById("other")!;

    await open(el);

    const close = closed(el);
    el.open = false;
    await el.updateComplete;
    other.focus();
    await close;

    expect(document.activeElement).toBe(other);
  });
});
