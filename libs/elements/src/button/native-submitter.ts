/** What {@link NativeSubmitter} needs from the button it submits for: a native submit button's content attributes. */
export interface NativeSubmitterHost extends HTMLElement {
  readonly name: string | null;
  readonly value: string | null;
  readonly formAction: string | null;
  readonly formEnctype: string | null;
  readonly formMethod: string | null;
  readonly formNoValidate: boolean;
  readonly formTarget: string | null;
}

/**
 * Submits a form on behalf of a custom submit button, so that the submission has a submitter.
 *
 * `form.requestSubmit(submitter)` only takes a native submit button of that form and throws a
 * `TypeError` for a custom element, form-associated or not. So a hidden native `<button>` with the
 * host's submission attributes stands in for it during the (synchronous) call. The browser then does
 * everything a native submitter does: `SubmitEvent.submitter`, `name` / `value` in the form data,
 * `returnValue` of a dialog, and the `form*` overrides.
 *
 * The stand-in is the host's next sibling, so it has the same form owner (it also gets the host's `form`
 * attribute) and its entry has the host's position in the form data. It is not a child of the host: a
 * `submit` listener that changes the button's label (`button.textContent = "Saving…"`) would remove it
 * there, and the browser then drops `name` / `value` from the data.
 *
 * It is removed before `submit` returns, whether the form was submitted, cancelled or invalid. A
 * listener that uses `event.submitter` later (after an `await`) gets a detached button: its attributes
 * are still there, but `new FormData(form, submitter)` no longer accepts it.
 */
export class NativeSubmitter {
  /** Submits `form` with `host` as its submitter, validation and `submit` event included. */
  static submit(form: HTMLFormElement, host: NativeSubmitterHost): void {
    const submitter = NativeSubmitter.#standInFor(host);

    try {
      host.after(submitter);
      form.requestSubmit(submitter);
    } finally {
      submitter.remove();
    }
  }

  /** A native submit button with the host's submission attributes; those that are `null` are left out. */
  static #standInFor(host: NativeSubmitterHost): HTMLButtonElement {
    const attributes = {
      form: host.getAttribute("form"),
      name: host.name,
      value: host.value,
      formaction: host.formAction,
      formenctype: host.formEnctype,
      formmethod: host.formMethod,
      formnovalidate: host.formNoValidate ? "" : null,
      formtarget: host.formTarget,
    };
    const submitter = host.ownerDocument.createElement("button");

    submitter.type = "submit";
    submitter.hidden = true;
    Object.entries(attributes)
      .filter((entry): entry is [string, string] => entry[1] !== null)
      .forEach(([name, value]) => submitter.setAttribute(name, value));

    return submitter;
  }
}
