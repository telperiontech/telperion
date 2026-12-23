import type { ReactiveController, ReactiveControllerHost } from "lit";

/** What {@link PopoverInvoker} needs from the button it opens popovers for. */
export interface PopoverInvokerHost extends ReactiveControllerHost, HTMLElement {
  /** The popover the button controls, if there is one. */
  readonly popoverTargetElement: HTMLElement | null;
  /** `show`, `hide`, or anything else for toggling, as the `popovertargetaction` attribute of `<button>`. */
  readonly popoverTargetAction: string | null;
}

/** `showPopover` with its option, which the DOM types of TypeScript do not have yet. */
interface PopoverWithSource {
  showPopover(options: { source: HTMLElement }): void;
}

/**
 * Lets a custom button control a popover the way `<button popovertarget>` does, which browsers only
 * offer to native buttons.
 *
 * The popover is opened with the host as its `source`, so the browser treats it as the invoker: the
 * popover stays open together with a popover the host is in, and is anchored to it by default. Browsers
 * without `source` still open and close it. What `source` does not give a host with a shadow root is the
 * tab order: `Tab` does not go from the host into a popover elsewhere in the document.
 *
 * A press outside an `auto` popover closes it before the `click`, and only a native invoker is exempt
 * from that. So a `click` from a pointer goes by the state the press found: otherwise a press on the
 * button of an open popover would close it and open it again.
 */
export class PopoverInvoker implements ReactiveController {
  /** Whether the popover is to be open after an action, given whether it was open before. */
  static readonly #WANTED: Readonly<Record<string, (open: boolean) => boolean>> = {
    show: () => true,
    hide: () => false,
  };

  readonly #host: PopoverInvokerHost;

  /** Whether the popover was open when the pointer was last pressed on the host. */
  #openAtPress = false;

  /** Ends the listening for the popover's `toggle` event. */
  #watching = new AbortController();

  constructor(host: PopoverInvokerHost) {
    this.#host = host;
    host.addController(this);
    host.addEventListener("pointerdown", () => (this.#openAtPress = this.#open), { capture: true });
    // The popover may have been added to the document after the button.
    host.addEventListener("focus", () => host.requestUpdate());
  }

  /** `aria-expanded` of the host: `null` while it controls no popover. */
  get ariaExpanded(): string | null {
    return this.#target && String(this.#open);
  }

  /** The popover the host controls: `null` for an element that is not a popover or not in the document. */
  get #target(): HTMLElement | null {
    const target = this.#host.popoverTargetElement;

    return target?.isConnected && target.popover ? target : null;
  }

  get #open(): boolean {
    return this.#target?.matches(":popover-open") ?? false;
  }

  /** Shows, hides or toggles the popover for `click`; does nothing when it is in the wanted state already. */
  invoke(click: MouseEvent): void {
    const target = this.#target;
    // `detail` counts the presses of a pointer: 0 for the keyboard and for `click()`
    const before = click.detail > 0 ? this.#openAtPress : this.#open;
    const wanted = (PopoverInvoker.#WANTED[this.#host.popoverTargetAction?.toLowerCase() ?? ""] ?? (open => !open))(before);

    if (!target || wanted === this.#open) return;

    if (wanted) {
      (target as PopoverWithSource).showPopover({ source: this.#host });
    } else {
      target.hidePopover();
    }
  }

  /** The host has moved, perhaps to another root. */
  hostConnected(): void {
    this.#host.requestUpdate();
  }

  hostUpdated(): void {
    this.#watch();
  }

  hostDisconnected(): void {
    this.#watching.abort();
  }

  /**
   * Updates the host when its popover opens or closes, whoever does it. `toggle` does not bubble, so it is
   * captured in the root: that also covers a popover rendered later, or again, with the same id.
   */
  #watch(): void {
    this.#watching.abort();

    if (!this.#host.isConnected || !this.#host.hasAttribute("popovertarget")) return;

    this.#watching = new AbortController();
    (this.#host.popoverTargetElement ?? this.#host).getRootNode().addEventListener(
      "toggle",
      event => event.target === this.#host.popoverTargetElement && this.#host.requestUpdate(),
      { capture: true, signal: this.#watching.signal },
    );
  }
}
