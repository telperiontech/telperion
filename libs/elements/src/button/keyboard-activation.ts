import { afterDispatch } from "./after-dispatch";

/**
 * Clicks a custom button from the keyboard the way browsers click a native one:
 *
 * - `Enter` clicks when it is pressed, `Space` when it is released, so the release does not land on
 *   whatever the click has moved the focus to;
 * - `Space` clicks once however long it is held, and not at all when the button loses the focus first;
 * - a listener that cancels the `keydown` (or, for `Space`, the `keyup`) prevents the click;
 * - `Space` does not scroll the page.
 *
 * Only keys on the host itself count, not those from its content. A disabled host needs no check here:
 * it does not act on the click.
 */
export class KeyboardActivation {
  /** What a key does when it is pressed on the host. */
  static readonly #PRESS: Readonly<Record<string, (activation: KeyboardActivation, event: KeyboardEvent) => void>> = {
    "Enter": (activation, event) => afterDispatch(event, () => activation.#clickOnce(event)),
    " ": (activation, event) => activation.#awaitRelease(event),
  };

  readonly #host: HTMLElement;

  /** Ends the wait for the release of `Space`; aborted when there is nothing to wait for. */
  #waiting = new AbortController();

  constructor(host: HTMLElement) {
    this.#host = host;
    host.addEventListener("keydown", this.#onKeydown);
    host.addEventListener("keypress", this.#onKeypress);
  }

  #onKeydown = (event: KeyboardEvent): void => {
    const press = KeyboardActivation.#PRESS[event.key];

    if (!press || event.composedPath()[0] !== this.#host) return;

    press(this, event);
  };

  /** The page scrolls on the `keypress` of `Space`. */
  #onKeypress = (event: KeyboardEvent): void => {
    if (event.key === " " && event.composedPath()[0] === this.#host) event.preventDefault();
  };

  /**
   * Clicks for a press of `Enter`, and cancels the rest of that press: its `keypress` would go to the
   * element the click has moved the focus to, and click that one too when it is a button.
   */
  #clickOnce(event: KeyboardEvent): void {
    event.preventDefault();
    this.#host.click();
  }

  /**
   * Clicks on the next release of `Space`, unless the focus leaves first or a listener cancelled the
   * press, which is known by then. A repeated press starts over.
   */
  #awaitRelease(press: KeyboardEvent): void {
    this.#waiting.abort();
    this.#waiting = new AbortController();

    const waiting = this.#waiting;
    const { signal } = waiting;

    this.#host.addEventListener("blur", () => waiting.abort(), { signal });
    this.#host.addEventListener("keyup", event => {
      if (event.key !== " ") return;

      waiting.abort();

      if (!press.defaultPrevented) afterDispatch(event, () => this.#host.click());
    }, { signal });
  }
}
