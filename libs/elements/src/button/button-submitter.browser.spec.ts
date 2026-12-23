import { afterEach, describe, expect, it, vi } from "vitest";

import "./button.element";

import type { ButtonElement } from "./button.element";

describe("<tp-button type=submit> as the form's submitter", () => {
  /** What a `submit` listener saw, read while the event was being dispatched. */
  interface Submission {
    submitter: HTMLButtonElement | null;
    /** The element the submitter stands next to: the pressed button. */
    owner: Element | null;
    data: [string, FormDataEntryValue][];
  }

  const setup = async (markup: string): Promise<ButtonElement[]> => {
    document.body.innerHTML = markup;

    const buttons = Array.from(document.querySelectorAll("tp-button"));
    await Promise.all(buttons.map(button => button.updateComplete));

    return buttons;
  };
  /** Records the submissions of the first form and cancels them. */
  const recordSubmissions = (form = document.querySelector("form")!): Submission[] => {
    const submissions: Submission[] = [];

    form.addEventListener("submit", event => {
      const submitter = event.submitter as HTMLButtonElement | null;

      event.preventDefault();
      submissions.push({
        submitter,
        owner: submitter?.previousElementSibling ?? null,
        data: Array.from(new FormData(form, submitter)),
      });
    });

    return submissions;
  };
  const press = (target: Element, key: string): boolean =>
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  const pressSpace = (target: Element): boolean =>
    press(target, " ") && target.dispatchEvent(new KeyboardEvent("keyup", { key: " ", bubbles: true, cancelable: true }));
  /** Every element in the document: equal before and after when nothing is left behind. */
  const elements = (): Element[] => Array.from(document.querySelectorAll("*"));
  const twoButtons = `
    <form>
      <input name="title" value="Layer" />
      <tp-button type="submit" name="action" value="keep">Keep</tp-button>
      <tp-button type="submit" name="action" value="delete">Delete</tp-button>
      <input name="note" value="last" />
    </form>
  `;

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it.each<[string, (button: ButtonElement) => void]>([
    ["a click", button => button.click()],
    ["Space", button => pressSpace(button)],
    ["Enter", button => press(button, "Enter")],
  ])("is told apart by its value on %s", async (_, activate) => {
    const [, remove] = await setup(twoButtons);
    const submissions = recordSubmissions();

    activate(remove);

    expect(submissions).toHaveLength(1);
    expect(submissions[0].submitter).toBeInstanceOf(HTMLButtonElement);
    expect(submissions[0].submitter!.value).toBe("delete");
    expect(submissions[0].owner).toBe(remove);
  });

  it("is the submitter of an implicit submission", async () => {
    const [keep] = await setup(twoButtons);
    const submissions = recordSubmissions();

    press(document.querySelector("input")!, "Enter");

    expect(submissions.map(({ owner, submitter }) => [owner, submitter!.value])).toEqual([[keep, "keep"]]);
  });

  it("adds its name and value to the form data at its own position", async () => {
    const [, remove] = await setup(twoButtons);
    const submissions = recordSubmissions();

    remove.click();

    expect(submissions[0].data).toEqual([["title", "Layer"], ["action", "delete"], ["note", "last"]]);
  });

  it("adds nothing to the form data without a name, or when another button submits", async () => {
    const [plain] = await setup(`
      <form>
        <tp-button type="submit" value="plain">Plain</tp-button>
        <tp-button type="submit" name="action" value="other">Other</tp-button>
      </form>
    `);
    const submissions = recordSubmissions();

    plain.click();

    expect(submissions[0].data).toEqual([]);
  });

  it("has no value attribute when the button has none", async () => {
    const [button] = await setup(`<form><tp-button type="submit">Send</tp-button></form>`);
    const submissions = recordSubmissions();

    button.click();

    expect(submissions[0].submitter!.hasAttribute("value")).toBe(false);
  });

  it("uses properties set right before the click, and reflects them", async () => {
    const [button] = await setup(`<form><tp-button type="submit">Send</tp-button></form>`);
    const submissions = recordSubmissions();

    Object.assign(button, { name: "action", value: "late" });
    button.click();
    await button.updateComplete;

    expect(submissions[0].data).toEqual([["action", "late"]]);
    expect(button.getAttribute("name")).toBe("action");
    expect(button.getAttribute("value")).toBe("late");
  });

  it("skips validation with formnovalidate only", async () => {
    const [strict, lax] = await setup(`
      <form>
        <input name="title" required />
        <tp-button type="submit" value="strict">Save</tp-button>
        <tp-button type="submit" value="lax" formnovalidate>Cancel</tp-button>
      </form>
    `);
    const submissions = recordSubmissions();

    strict.click();
    lax.click();

    expect(submissions.map(({ submitter }) => submitter!.value)).toEqual(["lax"]);
  });

  it("submits with its formaction, formmethod, formenctype and formtarget", async () => {
    const [button] = await setup(`
      <form action="/form-action" method="post" target="fallback">
        <input name="q" value="1" />
        <tp-button type="submit" name="action" value="go" formaction="/button-action" formmethod="get"
          formenctype="multipart/form-data" formtarget="result">Go</tp-button>
      </form>
      <iframe name="result"></iframe>
      <iframe name="fallback"></iframe>
    `);
    const frame = document.querySelector("iframe")!;
    const attributes: string[][] = [];
    document.querySelector("form")!.addEventListener("submit", event => {
      const { formMethod, formEnctype, formTarget } = event.submitter as HTMLButtonElement;
      attributes.push([formMethod, formEnctype, formTarget]);
    });

    button.click();
    await vi.waitFor(() => expect(frame.contentWindow!.location.pathname).toBe("/button-action"));

    expect(frame.contentWindow!.location.search).toBe("?q=1&action=go");
    expect(attributes).toEqual([["get", "multipart/form-data", "result"]]);
  });

  it("submits the form its form attribute points to", async () => {
    const [button] = await setup(`
      <form id="target"><input name="q" value="1" /></form>
      <form id="around">
        <tp-button type="submit" form="target" name="action" value="go">Go</tp-button>
      </form>
    `);
    const submissions = recordSubmissions(document.querySelector<HTMLFormElement>("#target")!);

    button.click();

    expect(submissions.map(({ data }) => data)).toEqual([[["q", "1"], ["action", "go"]]]);
  });

  it("stays in the form data when a submit listener changes the button's label", async () => {
    const [button] = await setup(`
      <form method="get" target="result"><tp-button type="submit" name="action" value="go">Go</tp-button></form>
      <iframe name="result"></iframe>
    `);
    const form = document.querySelector("form")!;
    const entries: [string, FormDataEntryValue][] = [];
    form.addEventListener("submit", () => (button.textContent = "Saving…"));
    form.addEventListener("formdata", event => entries.push(...event.formData));

    button.click();

    expect(entries).toEqual([["action", "go"]]);
  });

  it("submits nothing while disabled", async () => {
    const [button] = await setup(`<form><tp-button type="submit" value="go" disabled>Go</tp-button></form>`);
    const submissions = recordSubmissions();

    button.click();
    press(button, "Enter");

    expect(submissions).toEqual([]);
  });

  describe("leaves nothing behind", () => {
    const outcomes: [string, string, (event: SubmitEvent) => void, number][] = [
      ["a submission", `<form method="dialog">`, () => undefined, 1],
      ["a cancelled submission", `<form>`, event => event.preventDefault(), 1],
      ["a failed validation", `<form><input required />`, () => undefined, 0],
    ];

    it.each(outcomes)("after %s", async (_, formTag, listener, submits) => {
      const [button] = await setup(`${formTag}<tp-button type="submit" value="go">Go</tp-button></form>`);
      const form = document.querySelector("form")!;
      const onSubmit = vi.fn(listener);
      const before = elements();
      const controls = Array.from(form.elements);
      form.addEventListener("submit", onSubmit);

      button.click();

      expect(onSubmit).toHaveBeenCalledTimes(submits);
      expect(elements()).toEqual(before);
      expect(Array.from(form.elements)).toEqual(controls);
    });

    it("keeps the focus", async () => {
      const [button] = await setup(`<form><tp-button type="submit" value="go">Go</tp-button></form>`);
      recordSubmissions();
      button.focus();

      button.click();

      expect(document.activeElement).toBe(button);
    });
  });
});
