/** What opens a popover: a click on its anchor, hovering or focusing it (a tap on touch screens), or only code. */
export type PopoverTriggerType = "manual" | "click" | "hover";

/** A press of a pointer on the anchor, and whether it found the popover open. */
interface Press {
  readonly touch: boolean;
  readonly open: boolean;
}

/**
 * Opens and closes a popover from its anchor, until {@link PopoverTrigger.release} is called.
 *
 * The browser closes an `auto` popover when something outside of it is pressed, the anchor included,
 * before the `click` comes. So a `click` of a pointer goes by the state its press found: toggling the
 * current state would open the popover again.
 *
 * A finger does not hover: its `pointerenter` and `pointerleave` only frame the tap. With `hover` a tap
 * on the anchor toggles the popover instead, and a tap elsewhere closes it.
 */
export class PopoverTrigger {
  /** How long a hovered popover stays open after the pointer or the focus left, to get from the anchor to it. */
  static readonly #HIDE_DELAY = 120;

  static readonly #WIRE: Readonly<Record<PopoverTriggerType, (trigger: PopoverTrigger) => void>> = {
    manual: () => undefined,
    click: trigger => trigger.#wireClick(),
    hover: trigger => trigger.#wireHover(),
  };

  readonly #popover: HTMLElement;
  readonly #anchor: HTMLElement;
  readonly #wired = new AbortController();

  /** The last press on the anchor, until its `click`. */
  #press: Press | undefined;
  #hiding: ReturnType<typeof setTimeout> | undefined;

  constructor(popover: HTMLElement, anchor: HTMLElement, type: PopoverTriggerType) {
    this.#popover = popover;
    this.#anchor = anchor;
    PopoverTrigger.#WIRE[type]?.(this);
  }

  /** Stops listening, and leaves the popover as it is. */
  release(): void {
    this.#wired.abort();
    this.#keep();
  }

  get #open(): boolean {
    return this.#popover.matches(":popover-open");
  }

  #wireClick(): void {
    this.#onAnchorClick(press => this.#toggle(!(press?.open ?? this.#open)));
  }

  #wireHover(): void {
    const show = (): void => this.#toggle(true);
    const hideSoon = (): void => this.#hideSoon();
    const keep = (): void => this.#keep();

    this.#listen(this.#anchor, "pointerenter", PopoverTrigger.#unlessTouch(show));
    this.#listen(this.#anchor, "pointerleave", PopoverTrigger.#unlessTouch(hideSoon));
    this.#listen(this.#anchor, "focusin", show);
    this.#listen(this.#anchor, "focusout", hideSoon);
    this.#listen(this.#popover, "pointerenter", keep);
    this.#listen(this.#popover, "pointerleave", PopoverTrigger.#unlessTouch(hideSoon));
    this.#listen(this.#popover, "focusin", keep);
    this.#listen(this.#popover, "focusout", hideSoon);
    // A press inside takes the focus from the anchor, which is no reason to close
    this.#listen(this.#popover, "click", keep);
    this.#onAnchorClick(press => press?.touch && this.#toggle(!press.open));
    this.#listen(document, "pointerup", event => this.#onTapElsewhere(event));
  }

  /** Runs `action` for a click on the anchor with the press it ends: none for the keyboard and for `click()`. */
  #onAnchorClick(action: (press: Press | undefined) => void): void {
    this.#listen(this.#anchor, "pointerdown", event => {
      this.#press = { touch: event.pointerType === "touch", open: this.#open };
    }, true);
    this.#listen(this.#anchor, "click", event => {
      const press = event.detail > 0 ? this.#press : undefined;

      this.#press = undefined;

      // The anchor may be an ancestor of the popover: a click on the popover's content is not one on the anchor
      if (!event.composedPath().includes(this.#popover)) action(press);
    });
  }

  /** Closes a `manual` popover; the browser does it for `auto`, and knows the popovers nested in it. */
  #onTapElsewhere(event: PointerEvent): void {
    const path = event.composedPath();

    if (event.pointerType !== "touch" || this.#popover.popover !== "manual" || path.includes(this.#popover) || path.includes(this.#anchor)) return;

    this.#toggle(false);
  }

  #toggle(open: boolean): void {
    this.#keep();

    try {
      this.#popover.togglePopover(open);
    } catch {
      /* not connected / unsupported */
    }
  }

  #hideSoon(): void {
    this.#keep();
    this.#hiding = setTimeout(() => this.#toggle(false), PopoverTrigger.#HIDE_DELAY);
  }

  /** Calls off a pending {@link #hideSoon}. */
  #keep(): void {
    clearTimeout(this.#hiding);
  }

  #listen<K extends keyof HTMLElementEventMap>(target: HTMLElement | Document, type: K, listener: (event: HTMLElementEventMap[K]) => void, capture = false): void {
    target.addEventListener(type, listener as EventListener, { capture, signal: this.#wired.signal });
  }

  static #unlessTouch(action: () => void): (event: PointerEvent) => void {
    return event => {
      if (event.pointerType !== "touch") action();
    };
  }
}
