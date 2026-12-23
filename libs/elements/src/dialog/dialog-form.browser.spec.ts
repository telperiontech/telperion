import { afterEach, describe, expect, it, vi } from "vitest";

import "../button/button.element";
import "./dialog-element";
import type { DialogCloseEventDetail, DialogElement } from "./dialog-element";

describe("<tp-dialog> with slotted forms", () => {
  const setup = async (markup: string): Promise<DialogElement> => {
    document.body.innerHTML = markup;

    const el = document.querySelector("tp-dialog") as DialogElement;
    await el.updateComplete;

    return el;
  };
  const closeEvents = (el: DialogElement): Array<CustomEvent<DialogCloseEventDetail>> => {
    const events: Array<CustomEvent<DialogCloseEventDetail>> = [];
    el.addEventListener("tp-dialog-close", event => events.push(event));

    return events;
  };
  const nextTask = (): Promise<void> => new Promise(resolve => setTimeout(resolve));

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("closes with the submitter's value for form[method=dialog]", async () => {
    const el = await setup(`
      <tp-dialog open>
        <form method="dialog">
          <button value="cancel">Cancel</button>
          <button id="confirm" value="confirm">Confirm</button>
        </form>
      </tp-dialog>
    `);
    const events = closeEvents(el);

    (document.getElementById("confirm") as HTMLButtonElement).click();
    await vi.waitFor(() => expect(events).toHaveLength(1));

    expect(el.open).toBe(false);
    expect(events[0].detail.returnValue).toBe("confirm");
    expect(el.returnValue).toBe("confirm");
  });

  it("closes for a submitter with formmethod=dialog", async () => {
    const el = await setup(`
      <tp-dialog open>
        <form method="post" action="javascript:void 0">
          <button id="cancel" formmethod="dialog" value="cancel">Cancel</button>
        </form>
      </tp-dialog>
    `);
    const events = closeEvents(el);

    (document.getElementById("cancel") as HTMLButtonElement).click();
    await vi.waitFor(() => expect(events).toHaveLength(1));

    expect(events[0].detail.returnValue).toBe("cancel");
  });

  it("closes on requestSubmit() without a submitter", async () => {
    const el = await setup(`<tp-dialog open><form method="dialog"></form></tp-dialog>`);
    const events = closeEvents(el);

    el.querySelector("form")!.requestSubmit();
    await vi.waitFor(() => expect(events).toHaveLength(1));

    expect(events[0].detail.returnValue).toBe("");
  });

  it("stays open when the submit event is cancelled", async () => {
    const el = await setup(`
      <tp-dialog open>
        <form method="dialog"><button id="ok" value="ok">OK</button></form>
      </tp-dialog>
    `);
    const events = closeEvents(el);
    el.querySelector("form")!.addEventListener("submit", event => event.preventDefault());

    (document.getElementById("ok") as HTMLButtonElement).click();
    await nextTask();

    expect(el.open).toBe(true);
    expect(events).toHaveLength(0);
  });

  it("stays open for forms with another method", async () => {
    const el = await setup(`
      <tp-dialog open>
        <form method="post"><button id="ok" value="ok">OK</button></form>
      </tp-dialog>
    `);
    const events = closeEvents(el);
    el.querySelector("form")!.addEventListener("submit", event => event.preventDefault());

    (document.getElementById("ok") as HTMLButtonElement).click();
    await nextTask();

    expect(el.open).toBe(true);
    expect(events).toHaveLength(0);
  });

  it("closes only the nested dialog a form belongs to", async () => {
    document.body.innerHTML = `
      <tp-dialog id="outer" open>
        <tp-dialog id="inner" open>
          <form method="dialog"><button id="ok" value="ok">OK</button></form>
        </tp-dialog>
      </tp-dialog>
    `;

    const outer = document.getElementById("outer") as DialogElement;
    const inner = document.getElementById("inner") as DialogElement;
    await outer.updateComplete;
    await inner.updateComplete;

    const outerEvents = closeEvents(outer);

    (document.getElementById("ok") as HTMLButtonElement).click();
    await vi.waitFor(() => expect(inner.open).toBe(false));
    await nextTask();

    expect(outer.open).toBe(true);
    // The inner close event bubbles through the outer host; the outer one fired none of its own.
    expect(outerEvents.map(event => event.target)).toEqual([inner]);
  });

  describe("submitted by <tp-button>", () => {
    const pressKey = (target: Element, key: string): void =>
      ["keydown", "keyup"].forEach(type => target.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true })));
    const question = `
      <tp-dialog open>
        <form method="dialog">
          <input name="reason" />
          <tp-button id="delete" type="submit" value="delete">Delete</tp-button>
          <tp-button id="keep" type="submit" value="keep">Keep</tp-button>
        </form>
      </tp-dialog>
    `;

    it.each<[string, string, () => void]>([
      ["a click", "delete", () => document.getElementById("delete")!.click()],
      ["a click on the other button", "keep", () => document.getElementById("keep")!.click()],
      ["Space", "keep", () => pressKey(document.getElementById("keep")!, " ")],
      ["Enter", "keep", () => pressKey(document.getElementById("keep")!, "Enter")],
      ["Enter in a text field", "delete", () => pressKey(document.querySelector("input")!, "Enter")],
    ])("closes with the button's value on %s", async (_, returnValue, activate) => {
      const el = await setup(question);
      const events = closeEvents(el);

      activate();
      await vi.waitFor(() => expect(events).toHaveLength(1));

      expect(events[0].detail.returnValue).toBe(returnValue);
    });

    it("closes for formmethod=dialog, past validation with formnovalidate", async () => {
      const el = await setup(`
        <tp-dialog open>
          <form method="post">
            <input name="title" required />
            <tp-button id="cancel" type="submit" formmethod="dialog" formnovalidate value="cancel">Cancel</tp-button>
          </form>
        </tp-dialog>
      `);
      const events = closeEvents(el);

      document.getElementById("cancel")!.click();
      await vi.waitFor(() => expect(events).toHaveLength(1));

      expect(events[0].detail.returnValue).toBe("cancel");
    });

    it("keeps returnValue for a button without a value", async () => {
      const el = await setup(`
        <tp-dialog open><form method="dialog"><tp-button id="ok" type="submit">OK</tp-button></form></tp-dialog>
      `);
      const events = closeEvents(el);

      document.getElementById("ok")!.click();
      await vi.waitFor(() => expect(events).toHaveLength(1));

      expect(events[0].detail.returnValue).toBe("");
    });
  });
});
