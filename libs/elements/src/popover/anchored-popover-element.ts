import { LitElement, html } from "lit";
import type { TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { DEFAULT_POSITION, parsePosition } from "./position";
import type { ParsedPosition } from "./position";

/**
 * What `<tp-popover>` and `<tp-menu>` share: a native popover next to an anchor, with `open` as its state.
 * It resolves the anchor and parses `position` onto the `data-pi` / `data-ti` / `data-pb` / `data-tb`
 * attributes; how it is placed from there, what opens it and what closes it is up to the element.
 *
 * It renders into the light DOM, so the app styles the element and its content directly.
 */
export abstract class AnchoredPopoverElement extends LitElement {
  /** CSS query selector of the anchor, resolved in the element's own tree. Without a match, the parent. */
  @property({ reflect: true })
  target: string | null = null;

  /**
   * The anchor element itself, for code: wins over `target`. An element in another tree than the
   * popover's works too (e.g. a light-DOM element for a popover in a shadow root), where a
   * `target` selector, looked up in the popover's own tree, cannot reach it.
   */
  @property({ attribute: false })
  anchor: HTMLElement | null = null;

  /** Placement spec: `<inline> to <target inline> / <block> to <target block>`, or one of its short forms. */
  @property({ reflect: true })
  position: string | null = null;

  /**
   * Whether the popover is shown. Setting it shows or hides the popover; a trigger, a light dismiss
   * or a call to `showPopover()` / `hidePopover()` sets it in turn, so it always tells the state.
   */
  @property({ type: Boolean, reflect: true })
  open = false;

  /** The native `popover` value. */
  protected abstract get popoverMode(): "auto" | "manual";

  /** The placement without a (valid) `position`. */
  protected get defaultPosition(): ParsedPosition {
    return DEFAULT_POSITION;
  }

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  protected override render(): TemplateResult {
    return html``;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("toggle", this.#followToggle);
    this.syncMode();
    this.#syncPosition();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("toggle", this.#followToggle);
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has("position")) this.#syncPosition();
    if (changed.has("open")) this.#syncOpen();
  }

  /** Mirrors {@link popoverMode} to the native attribute. */
  protected syncMode(): void {
    if (this.getAttribute("popover") !== this.popoverMode) this.setAttribute("popover", this.popoverMode);
  }

  /** Brings the native popover in line with `open`. */
  #syncOpen(): void {
    if (!this.isConnected || this.open === this.matches(":popover-open")) return;

    try {
      this.togglePopover(this.open);
    } catch {
      /* not a popover yet / unsupported */
    }

    // A cancelled `beforetoggle` left it closed: no `toggle` follows
    this.open = this.matches(":popover-open");
  }

  /** The native popover opened or closed: `open` follows it. */
  #followToggle = (event: Event): void => {
    this.open = (event as ToggleEvent).newState === "open";
  };

  /** The anchor: {@link anchor}, the match of {@link target}, or the parent. */
  protected resolveAnchor(): HTMLElement | null {
    if (this.anchor) return this.anchor;

    const selector = this.target;
    if (selector) {
      try {
        const root = this.getRootNode() as Document | ShadowRoot;
        const el = root.querySelector(selector);

        if (el instanceof HTMLElement) return el;
        console.warn(`<${this.localName}>: target "${selector}" did not resolve to an HTMLElement; using parentElement.`);
      } catch {
        console.warn(`<${this.localName}>: invalid target selector "${selector}"; using parentElement.`);
      }
    }
    return this.parentAnchor;
  }

  /** The parent element; directly inside a shadow root, the host: the component that contains the popover. */
  get parentAnchor(): HTMLElement | null {
    const root = this.getRootNode();
    const host = root instanceof ShadowRoot && root.host instanceof HTMLElement ? root.host : null;

    return this.parentElement ?? host;
  }

  #syncPosition(): void {
    const parsed = parsePosition(this.position);

    if (this.position && !parsed) {
      console.warn(`<${this.localName}>: invalid position "${this.position}"; using default.`);
    }

    const { popInline, targetInline, popBlock, targetBlock } = parsed ?? this.defaultPosition;

    this.dataset["pi"] = popInline;
    this.dataset["ti"] = targetInline;
    this.dataset["pb"] = popBlock;
    this.dataset["tb"] = targetBlock;
  }
}
