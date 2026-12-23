import { LitElement, css, html } from "lit";
import type { TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { uniqueId } from "@telperion/js-utils/unique-id";
import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";
import { DEFAULT_POSITION, parsePosition } from "./position";
import { AnchorFallbackController } from "./anchor-fallback";
import { PopoverTrigger } from "./trigger";
import type { PopoverTriggerType } from "./trigger";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A framework-agnostic popover element built on top of the native
     * Popover API and CSS Anchor Positioning.
     *
     * The element automatically receives the native `popover` attribute
     * (`auto` by default; configurable via the `mode` attribute), resolves
     * its anchor target from the `target` querySelector string (falling
     * back to its `parentElement` if the attribute is missing or fails to
     * resolve), and is positioned **entirely in CSS** via `anchor()` and
     * a `translate` of percentage values driven by the parsed `position`
     * attribute.
     *
     * No JavaScript is involved in placement &mdash; the four data-attrs
     * `data-pi`, `data-ti`, `data-pb`, `data-tb` map onto pre-baked CSS
     * rules in a singleton stylesheet.
     *
     * @example Basic usage with a parent anchor
     * ```html
     * <button>Anchor</button>
     * <div>
     *   <tp-popover position="center to center / bottom to top">
     *     I appear above my parent.
     *   </tp-popover>
     * </div>
     * ```
     *
     * @example Querying the anchor target
     * ```html
     * <button id="trigger">Click me</button>
     * <tp-popover target="#trigger" trigger="click"
     *             position="start to start / top to bottom">
     *   Popover content.
     * </tp-popover>
     * ```
     *
     * @example Fallback positions
     * The popover automatically flips off-axis when there is no room for
     * its primary placement, via the default
     * `position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline`.
     * Override on a per-popover basis with plain CSS:
     * ```css
     * tp-popover.no-flip { position-try-fallbacks: none; }
     * ```
     *
     * @attr target - CSS query selector resolved against `document` to find
     *   the anchor element. If missing or unresolved, the popover's
     *   `parentElement` is used.
     * @attr position - Placement spec. Supports four forms:
     *   - Full: `<pop-inl> to <tgt-inl> / <pop-blk> to <tgt-blk>`.
     *   - Two-keyword: `<inline> / <block>` (e.g. `center / top` →
     *     `center to center / bottom to top`). Each half may also be the full
     *     `a to b` form.
     *   - Single axis (no `/`): `<a> to <b>` for one axis only; the other
     *     axis defaults to its centered/middle form. E.g. `top to bottom` →
     *     `center to center / top to bottom`.
     *   - Single keyword: `start`/`center`/`end` (inline; block defaults to
     *     `middle to middle`) or `top`/`middle`/`bottom` (block; inline
     *     defaults to `center to center`).
     *
     *   Inline keywords: `start | center | end`.
     *   Block keywords: `top | middle | bottom`.
     *   Defaults to `center to center / bottom to top`.
     * @attr mode - Mirrored to the native `popover` attribute.
     *   `auto` (default) gives light-dismiss + only-one-open semantics;
     *   `manual` opts out.
     * @attr trigger - How the resolved target opens the popover.
     *   `click` (default), `manual`, or `hover` (also opens on focus).
     * @attr focus-on-open - Boolean. When the popover opens, move the focus
     *   to its first `[autofocus]` element, or to its first focusable one
     *   when none is marked. Use it for a popover that acts as a small dialog
     *   (`role="dialog"`): the native `autofocus` is blocked in cross-origin
     *   subframes. The native focus return on hide is unchanged.
     * @attr open - Boolean. Whether the popover is shown. Setting it shows or
     *   hides the popover; it follows the popover when a trigger or a light
     *   dismiss opens or closes it. Reflected, so a framework can bind
     *   `[open]` instead of calling `showPopover()` / `hidePopover()`.
     */
    "tp-popover": PopoverElement;
  }
}

/**
 * `<tp-popover>` &mdash; a native popover placed next to its `target` (a selector, by default its parent)
 * with CSS anchor positioning. `position` says which points meet, e.g. `center to center / bottom to top`;
 * `mode` is the native `popover` value.
 */
export class PopoverElement extends LitElement {
  // Pre-baked rules. Each instance gets:
  //   - data-pi/data-ti/data-pb/data-tb attributes set by JS,
  //   - inline `position-anchor: --tp-popover-N`,
  //   - inline `anchor-name: --tp-popover-N` on the resolved target.
  //
  // Use `margin` on the popover to add gap between the popover and its
  // anchor target. The default `position-try-fallbacks` flips the popover
  // off-axis when there is no room — the engine swaps `inset-*-start` with
  // `inset-*-end` and the `start`/`end` keywords inside `anchor()` for us,
  // and our translate-vars are symmetric so they remain correct after a
  // flip.
  static override styles = (() => {
    const style = css`
      tp-popover {
        inset: auto;
        translate: var(--tp-popover-translate-x, 0) var(--tp-popover-translate-y, 0);
        position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
        /* The anchor's width, e.g. for min-inline-size: var(--tp-popover-anchor-width).
           AnchorFallbackController writes the fallback where there is no anchor-size(). */
        --tp-popover-anchor-width: var(--tp-popover-fallback-anchor-width, anchor-size(width));

        /* The target edge as an anchor() side. Attribute selectors rather than typed attr(),
           which only Chromium has: in other engines anchor(var(…)) would be invalid and the
           popover would fall back to the center of the viewport. */
        &[data-ti="start"] { --tp-popover-inline-position: start; }
        &[data-ti="center"] { --tp-popover-inline-position: center; }
        &[data-ti="end"] { --tp-popover-inline-position: end; }
        &[data-tb="top"] { --tp-popover-block-position: top; }
        &[data-tb="middle"] { --tp-popover-block-position: center; }
        &[data-tb="bottom"] { --tp-popover-block-position: bottom; }

        &[data-pi="start"],
        &[data-pi="center"] {
          inset-inline-start: anchor(var(--tp-popover-inline-position));
        }

        &[data-pi="center"] {
          --tp-popover-translate-x: -50%;
        }

        &[data-pi="end"] {
          inset-inline-end: anchor(var(--tp-popover-inline-position));
        }

        &[data-pb="top"],
        &[data-pb="middle"] {
          inset-block-start: anchor(var(--tp-popover-block-position));
        }

        &[data-pb="middle"] {
          --tp-popover-translate-y: -50%;
        }

        &[data-pb="bottom"] {
          inset-block-end: anchor(var(--tp-popover-block-position));
        }

        /* Without anchor positioning the anchor() rules above are dropped: AnchorFallbackController
           writes the position, centering and flipping included, so the translate goes. */
        @supports not (anchor-name: --a) {
          top: var(--tp-popover-fallback-y, auto);
          left: var(--tp-popover-fallback-x, auto);
          translate: none;
        }
      }
    `;

    adoptDocumentStyles(style);

    return style;
  })();

  /** Mirrored to the native `popover` attribute. */
  @property({ reflect: true })
  mode: "auto" | "manual" = "auto";

  /** CSS query selector resolved against `document`. */
  @property({ reflect: true })
  target: string | null = null;

  /** Placement spec — see class docs. */
  @property({ reflect: true })
  position: string | null = null;

  /**
   * How the resolved target opens the popover: `click` toggles it; `hover` shows it while the target or the
   * popover is hovered or focused, and on touch screens a tap toggles it; `manual` leaves it to code.
   */
  @property({ reflect: true })
  trigger: PopoverTriggerType = "click";

  /**
   * When the popover opens, focus its first `[autofocus]` element, or its first focusable one.
   * The native popover focuses an `[autofocus]` element itself, but browsers block that in
   * cross-origin subframes; this does it on the `toggle` event, where nothing blocks it.
   */
  @property({ type: Boolean, reflect: true, attribute: "focus-on-open" })
  focusOnOpen = false;

  /**
   * Whether the popover is shown. Setting it shows or hides the popover; a trigger, a light dismiss
   * or a call to `showPopover()` / `hidePopover()` sets it in turn, so it always tells the state.
   */
  @property({ type: Boolean, reflect: true })
  open = false;

  /** Per-instance anchor id (without the leading `--`). */
  readonly #anchorId = uniqueId("tp-popover");

  /** Places the popover in engines without CSS anchor positioning; `null` where CSS does it */
  protected readonly anchorFallback = AnchorFallbackController.needed ? new AnchorFallbackController(this) : null;

  /** Currently resolved anchor element (if any). */
  #anchorEl: HTMLElement | null = null;

  /** The currently-resolved anchor element. */
  get anchorElement(): HTMLElement | null {
    return this.#anchorEl;
  }

  /** Custom-property name (with leading `--`) bound on the anchor. */
  get anchorName(): string {
    return `--${this.#anchorId}`;
  }

  /** Whether we set `anchor-name` on the current anchor (so we clean up). */
  #anchorNameSet = false;

  /** Opens and closes the popover from the current anchor. */
  #trigger: PopoverTrigger | null = null;

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("toggle", this.#onToggle);
    this.addEventListener("toggle", this.#followToggle);
    this.#syncMode();
    this.#syncAnchor();
    this.#syncPosition();
    this.#syncTrigger();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("toggle", this.#onToggle);
    this.removeEventListener("toggle", this.#followToggle);
    this.#clearTrigger();
    this.#releaseAnchor();
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has("mode")) this.#syncMode();
    if (changed.has("target")) {
      this.#syncAnchor();
      this.#syncTrigger();
    }
    if (changed.has("position")) this.#syncPosition();
    if (changed.has("trigger")) this.#syncTrigger();
    if (changed.has("open")) this.#syncOpen();
  }

  protected override render(): TemplateResult {
    return html``;
  }

  // -- Mode / popover attr --------------------------------------------------

  #syncMode(): void {
    const value = this.mode === "manual" ? "manual" : "auto";
    if (this.getAttribute("popover") !== value) {
      this.setAttribute("popover", value);
    }
  }

  // -- Open ------------------------------------------------------------------

  /** Brings the native popover in line with `open`. */
  #syncOpen(): void {
    if (!this.isConnected || this.open === this.matches(":popover-open")) return;

    try {
      this.togglePopover(this.open);
    } catch {
      /* not a popover yet / unsupported */
    }
  }

  /** The native popover opened or closed: `open` follows it. */
  #followToggle = (event: Event): void => {
    this.open = (event as ToggleEvent).newState === "open";
  };

  // -- Focus on open -------------------------------------------------------

  /**
   * Elements that can take the focus, in the order {@link PopoverElement.focusTarget} tries them:
   * a marked one first, then any focusable one. Disabled, hidden or `tabindex="-1"` matches are
   * skipped there.
   */
  private static readonly focusable = [
    "[autofocus]",
    'a[href], area[href], button, input:not([type="hidden"]), select, textarea, iframe, summary, [contenteditable]:not([contenteditable="false"]), [tabindex]',
  ];

  /** The popover opened: with `focus-on-open`, move the focus in, unless it is there already. */
  #onToggle = (event: Event): void => {
    if (!this.focusOnOpen || (event as ToggleEvent).newState !== "open" || this.contains(document.activeElement)) return;

    PopoverElement.focusTarget(this)?.focus();
  };

  /** The first element in `root` that matches a {@link PopoverElement.focusable} selector and can take the focus. */
  private static focusTarget(root: HTMLElement): HTMLElement | undefined {
    return PopoverElement.focusable
      .flatMap(selector => [...root.querySelectorAll<HTMLElement>(selector)])
      .find(PopoverElement.canFocus);
  }

  /** Whether `el` takes the focus: enabled, rendered, and not taken out with `tabindex="-1"` (unless it is marked `autofocus`). */
  private static canFocus(el: HTMLElement): boolean {
    return !el.matches(":disabled, [inert], [inert] *") && (el.tabIndex >= 0 || el.hasAttribute("autofocus")) && el.checkVisibility();
  }

  // -- Anchor resolution ----------------------------------------------------

  #resolveTarget(): HTMLElement | null {
    const selector = this.target;
    if (selector) {
      try {
        const root = this.getRootNode() as Document | ShadowRoot;
        const el = root.querySelector(selector);

        if (el instanceof HTMLElement) return el;
        console.warn(`<tp-popover>: target "${selector}" did not resolve to an HTMLElement; using parentElement.`);
      } catch {
        console.warn(`<tp-popover>: invalid target selector "${selector}"; using parentElement.`);
      }
    }
    const parent = this.parentElement;
    if (parent instanceof HTMLElement) return parent;
    // No parent element — likely placed directly inside a ShadowRoot.
    // Climb out to the shadow host so the popover anchors to the component
    // that contains it (e.g. a Lit element using shadow DOM).
    const root = this.getRootNode();
    if (root instanceof ShadowRoot && root.host instanceof HTMLElement) {
      return root.host;
    }
    return null;
  }

  #syncAnchor(): void {
    const next = this.#resolveTarget();
    if (next === this.#anchorEl) {
      // Re-apply in case the target lost its anchor-name in between.
      if (next) this.#applyAnchorTo(next);
      return;
    }
    this.#releaseAnchor();
    this.#anchorEl = next;
    if (next) this.#applyAnchorTo(next);
  }

  #applyAnchorTo(el: HTMLElement): void {
    const cssName = `--${this.#anchorId}`;
    const existing = el.style.getPropertyValue("anchor-name").trim();
    if (existing && existing !== cssName) {
      // Don't overwrite a pre-existing anchor-name; just bind to it.
      this.style.setProperty("position-anchor", existing);
      this.#anchorNameSet = false;
      return;
    }
    el.style.setProperty("anchor-name", cssName);
    this.style.setProperty("position-anchor", cssName);
    this.#anchorNameSet = true;
  }

  #releaseAnchor(): void {
    if (this.#anchorEl && this.#anchorNameSet) {
      const cssName = `--${this.#anchorId}`;
      if (this.#anchorEl.style.getPropertyValue("anchor-name").trim() === cssName) {
        this.#anchorEl.style.removeProperty("anchor-name");
      }
    }
    this.#anchorEl = null;
    this.#anchorNameSet = false;
    this.style.removeProperty("position-anchor");
  }

  // -- Position parsing -----------------------------------------------------

  #syncPosition(): void {
    let parsed = parsePosition(this.position);
    if (this.position && !parsed) {
      console.warn(`<tp-popover>: invalid position "${this.position}"; using default.`);
    }
    parsed ??= DEFAULT_POSITION;

    this.dataset["pi"] = parsed.popInline;
    this.dataset["ti"] = parsed.targetInline;
    this.dataset["pb"] = parsed.popBlock;
    this.dataset["tb"] = parsed.targetBlock;
  }

  // -- Trigger handling -----------------------------------------------------

  #clearTrigger(): void {
    this.#trigger?.release();
    this.#trigger = null;
  }

  #syncTrigger(): void {
    this.#clearTrigger();
    this.#trigger = this.#anchorEl && new PopoverTrigger(this, this.#anchorEl, this.trigger);
  }
}

if (!customElements.get("tp-popover")) customElements.define("tp-popover", PopoverElement);
