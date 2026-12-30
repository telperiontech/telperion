import { css, html } from "lit";
import { property } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";
import { ShadeMixerLitElement } from "../utils/shade-mixer-lit-element";
import { afterDispatch } from "./after-dispatch";
import { CommandInvoker } from "./command-invoker";
import { ImplicitSubmissionController } from "./implicit-submission";
import { KeyboardActivation } from "./keyboard-activation";
import { NativeSubmitter } from "./native-submitter";
import { PopoverInvoker } from "./popover-invoker";

/**
 * Visual treatment applied by `<tp-button>`.
 *
 * - `solid`: filled background using the resolved color.
 * - `outline`: transparent background with a colored border and text; subtle background tint on hover.
 * - `ghost`: like `outline` but without the border &mdash; transparent background with colored text and the same subtle tint on hover.
 * - `text`: no background or border &mdash; just colored text with an underline on hover.
 */
export type ButtonVariant = "solid" | "outline" | "text" | "ghost";

/**
 * Mirrors the native HTML `<button>` `type` attribute.
 *
 * - `button`: no implicit form behaviour (default).
 * - `submit`: clicks/Enter submit the associated form (`form.requestSubmit()`) with the button as its
 *   submitter. When it is the form's first submit button, `Enter` in one of the form's fields clicks it (implicit submission).
 * - `reset`: clicks/Enter call `form.reset()` on the associated form.
 */
export type ButtonType = "button" | "submit" | "reset";

/**
 * What a `<tp-button>` is, derived from `href`: a `button` without it, a `link` with it.
 *
 * Each mode has the same set of semantics (see `ButtonElement.semantics`), so the element applies
 * one shape in one code path; the modes differ only in the values.
 */
export type ButtonMode = "button" | "link";

/** The ARIA semantics of one {@link ButtonMode}, for the host and for its inner anchor. */
interface ButtonSemantics {
  /** `role` of the host, through `ElementInternals`. */
  readonly role: string | null;
  /** `aria-disabled` of the host, through `ElementInternals`. */
  readonly ariaDisabled: string | null;
  /** `aria-pressed` of the host, through `ElementInternals`. */
  readonly ariaPressed: string | null;
  /** `aria-expanded` of the host, through `ElementInternals`. */
  readonly ariaExpanded: string | null;
  /** `tabindex` attribute of the host; `null` removes it. */
  readonly tabindex: string | null;
  /** Attributes of the anchor in the shadow root. Without `href` it is a plain, unfocusable container. */
  readonly anchor: {
    readonly href: string | undefined;
    readonly role: string | undefined;
    readonly ariaDisabled: string | undefined;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "tp-button": ButtonElement;
  }
}

/**
 * `<tp-button>` &mdash; framework-agnostic, form-associated button.
 *
 * Behaves like the native `<button>` element:
 *
 * - Participates in the tab order (`tabindex="0"` on connect; `-1` while disabled).
 * - Activates on `Enter` when it is pressed and on `Space` when it is released (see {@link KeyboardActivation}).
 * - Submits or resets its form after every listener of the `click` has run, and not at all when one of
 *   them calls `preventDefault()`.
 * - With `popovertarget` it opens and closes a popover (see {@link PopoverInvoker}).
 * - With `command` and `commandfor` it opens and closes a dialog, native or `<tp-dialog>`, or sends a
 *   custom command (see {@link CommandInvoker}).
 * - With `type="submit"` calls `form.requestSubmit()`; with `type="reset"` calls `form.reset()`.
 * - With `type="submit"` it is the submitter of the form: its `name` / `value` join the form data, its
 *   `value` is the `returnValue` of the dialog a `form[method=dialog]` closes, and `formaction`,
 *   `formenctype`, `formmethod`, `formnovalidate` and `formtarget` override the form's own. The browser
 *   accepts only a native button there, so `SubmitEvent.submitter` is a hidden `<button>` with the same
 *   attributes, next to the `<tp-button>` while the form is submitted (see {@link NativeSubmitter}).
 * - With `type="submit"` it is a default button for implicit submission: while it is the form's first
 *   submit button, `Enter` in a text field, a checkbox or a radio button of the form clicks it, and submits nothing while it is
 *   disabled (see {@link ImplicitSubmissionController}).
 * - When `disabled`, or inside a disabled `<fieldset>`, blocks click and keyboard activation and updates `aria-disabled`.
 * - Announces `role="button"` to assistive technology via `ElementInternals`.
 * - With `pressed` set it is a toggle button: `aria-pressed` is announced through `ElementInternals`,
 *   so no ARIA attribute is needed on the host. The consumer flips `pressed` (e.g. on `click`).
 *
 * With `href` set it is a **link** that looks like a button: the content is wrapped in a real
 * `<a href>` in its shadow root, which is the element in the tab order and the accessibility tree
 * (role `link`, named by the content) and covers the whole button, padding included. Clicks, `Enter`,
 * middle-click, "open in new tab", the status bar URL and `target` / `rel` / `download` are the
 * browser's own link behaviour; no script navigates and no form is submitted, so it works under a
 * strict CSP (`form-action 'self'`) for a same-origin URL that redirects elsewhere. The host itself
 * then has no role and no `tabindex`, and `type` is ignored: it neither submits nor resets its form
 * and is never the form's default button. A disabled link has no `href` on its anchor, so it is not
 * focusable and does not navigate, and it is announced as a disabled link (`role="link"`,
 * `aria-disabled="true"`).
 *
 * Color is supplied through {@link ShadeMixerLitElement}: pick a palette token via `color`,
 * then lighten or darken it through `shade` (`0`&ndash;`1000`, `500` is the base color).
 * The content stays in the **light DOM** (it is slotted into the anchor in a small shadow root)
 * and every style of the button is a document style on `tp-button`, so global CSS, Tailwind
 * utilities, and consumer tokens apply to the host and its content directly. The anchor inherits
 * the host's layout and fills it, in both modes.
 *
 * The content is laid out as an inline flex row: children (e.g. a `<tp-icon>` next to text) are
 * centred vertically with a `0.5em` gap. The layout lives in `@layer base`, so utility classes
 * (`flex`, `w-full`, `gap-2`, `justify-start`, &hellip;) override it.
 *
 * @element tp-button
 *
 * @attr {"solid" | "outline" | "ghost" | "text"} [variant="solid"] - Visual treatment.
 * @attr {"button" | "submit" | "reset"} [type="button"] - Native button semantics.
 * @attr {boolean} [disabled=false] - Disables interaction and removes the button from the tab order.
 * @attr {string} [name] - Submit only: name of the button's entry in the form data. Without it, `value` is not in the data.
 * @attr {string} [value] - Submit only: value of the button's entry in the form data, and `returnValue` of the dialog its `form[method=dialog]` closes.
 * @attr {string} [formaction] - Submit only: overrides the form's `action`.
 * @attr {string} [formenctype] - Submit only: overrides the form's `enctype`.
 * @attr {string} [formmethod] - Submit only: overrides the form's `method` (`get`, `post`, `dialog`).
 * @attr {boolean} [formnovalidate=false] - Submit only: submits without validating the form.
 * @attr {string} [formtarget] - Submit only: overrides the form's `target`.
 * @attr {string} [command] - What to tell the element of `commandfor`: `show-modal`, `close` or `request-close` for a dialog (native or `<tp-dialog>`), or a custom command that starts with `--`.
 * @attr {string} [commandfor] - Id of the element the `command` is for.
 * @attr {string} [href] - Makes it a link to this URL (see above).
 * @attr {string} [target] - Link only: where to open `href` (`_blank`, a frame name, &hellip;), as on `<a>`.
 * @attr {string} [rel] - Link only: the link types of `href` (`noopener`, `external`, &hellip;), as on `<a>`.
 * @attr {string} [download] - Link only: download `href` instead of navigating, as on `<a>`; the value is the suggested file name.
 * @attr {"true" | "false"} [pressed] - Makes it a toggle button and states whether it is pressed (`aria-pressed` through `ElementInternals`). `pressed` or `pressed="true"` is pressed, `pressed="false"` is not pressed, no attribute is not a toggle button. Reflected as `"true"` / `"false"`.
 * @attr {string} [color="contrast"] - Palette token (`primary`, `secondary`, `success`, &hellip;) inherited from {@link ShadeMixerLitElement}.
 * @attr {number} [shade=500] - Shade between `0` (lightest) and `1000` (darkest); `500` is the base color.
 * @attr {"none" | "black" | "white"} [mixer="none"] - Auto-derived from `shade` (read-only output).
 *
 * @cssprop --tp-button-color - Resolved background/text color (defaults to the calculated palette color).
 * @cssprop --tp-button-contrast-color - Text color of `solid`: black or white, computed from `--tp-button-color`.
 * @cssprop --tp-button-active-mixer-color - Color blended into `--tp-button-color` to compute the hover/active color. Defaults to `transparent` for `outline` / `ghost` (subtle tint), to `CanvasText` for `text` (away from the page) and, for `solid`, to the inverse of `--tp-button-contrast-color` (away from its text: darker under white text, lighter under black text). A `solid` button with `color="contrast"` is at the end of the scale already and mixes `--tp-button-contrast-color` itself.
 * @cssprop --tp-button-active-mixer-percentage - Amount of `--tp-button-color` retained when blending against the mixer color. Defaults to `10%` for `outline` / `ghost` and `80%` for `solid` / `text`. Lower values produce a stronger hover effect.
 * @cssprop --tp-button-disabled-mixer-color - Color a disabled button fades into. Defaults to `Canvas`, the page color of the used `color-scheme`.
 * @cssprop --tp-button-disabled-mixer-percentage - Amount of the color a disabled button keeps. Defaults to `65%` (`outline` / `ghost` / `text`) and `50%` (`solid`).
 * @cssprop --tp-button-disabled-color - Final disabled color (it replaces `--tp-button-color` while `disabled`), computed as `color-mix(in oklab, var(--tp-calc-element-color) var(--tp-button-disabled-mixer-percentage), var(--tp-button-disabled-mixer-color))`. Override directly for an exact color.
 * @cssprop --tp-button-active-color - Final hover/active color, computed as `color-mix(in oklab, var(--tp-button-color) var(--tp-button-active-mixer-percentage), var(--tp-button-active-mixer-color) calc(100% - var(--tp-button-active-mixer-percentage)))`. Override directly to fully customize the hover color.
 *
 * @csspart link - The `<a>` that wraps the content. It is a link only with `href`.
 *
 * @example
 * ```html
 * <tp-button>Click me</tp-button>
 * <tp-button variant="outline" color="success">Save</tp-button>
 * <tp-button variant="text" color="danger" disabled>Delete</tp-button>
 *
 * <form>
 *   <input name="email" type="email" />
 *   <tp-button type="submit" color="primary">Subscribe</tp-button>
 * </form>
 *
 * <tp-button href="/sign-in/start" variant="outline" color="secondary">
 *   <tp-icon>login</tp-icon> Continue
 * </tp-button>
 * ```
 */
export class ButtonElement extends ShadeMixerLitElement {
  /** Marks the element as form-associated so `attachInternals().form` is populated. */
  static formAssociated = true;

  /**
   * The button's look, adopted by the document (not the shadow root) so global CSS, Tailwind
   * utilities and consumer tokens win over it and style the host and the slotted content directly.
   */
  private static readonly documentStyles = (() => {
    const style = css`
      @layer base {
        tp-button {
          ${ShadeMixerLitElement.shadedElementStyles}
          --tp-button-color: var(--tp-calc-element-color);
          --tp-button-contrast-color: ${ShadeMixerLitElement.contrastOf(css`var(--tp-button-color)`)};
          --tp-button-active-mixer-color: transparent;
          --tp-button-active-mixer-percentage: 10%;
          --tp-button-active-color: color-mix(in oklab, var(--tp-button-color) var(--tp-button-active-mixer-percentage), var(--tp-button-active-mixer-color) calc(100% - var(--tp-button-active-mixer-percentage)));
          /* A disabled button fades into the page (Canvas follows color-scheme), not to white: what is
             left of its color keeps the same side of the contrast with the page in either scheme. */
          --tp-button-disabled-mixer-color: Canvas;
          --tp-button-disabled-mixer-percentage: 65%;
          --tp-button-disabled-color: color-mix(in oklab, var(--tp-calc-element-color) var(--tp-button-disabled-mixer-percentage), var(--tp-button-disabled-mixer-color));
          /* Content (e.g. a <tp-icon> next to text) is centred on one line with a small gap.
             In the base layer, so utility classes such as flex, w-full or gap-2 still win. */
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.5em;
          border: 1px solid transparent;
          cursor: pointer;
          outline-offset: 1em;
          outline: 1px solid transparent;
          transform: scale(1);
          transition: all 0.18s ease;
          transition-property: background-color, color, outline-color, outline-offset, transform, border-width;
          /* Touch: no grey tap box, no double-tap zoom delay, no text selection or callout on long press. */
          -webkit-tap-highlight-color: transparent;
          touch-action: manipulation;
          -webkit-user-select: none;
          user-select: none;
          -webkit-touch-callout: none;

          &:active {
            transform: scale(0.98);
          }

          /* Keyboard focus only: a tap or a click focuses the button too, but shows no ring. */
          &:not(:active):focus-visible {
            outline-color: var(--tp-button-color);
            outline-offset: 2px;
          }

          /* Its own attribute, or a disabled fieldset around it (which does not disable a link). */
          &[disabled],
          &:where(:not([href])):disabled {
            --tp-button-color: var(--tp-button-disabled-color);
            --tp-button-contrast-color: color-mix(in oklab, var(--tp-calc-contrast-color) 50%, transparent);
            pointer-events: none;
            cursor: not-allowed;
          }

          &[variant="solid"],
          &[variant="outline"],
          &[variant="ghost"] {
            padding-inline: 1em;
            padding-block: 0.5em;

            /* Pressing gives the active color everywhere; hovering only where a pointer can hover,
               so the color does not stick after a tap on touch screens. */
            &:active {
              background-color: var(--tp-button-active-color);
            }

            @media (hover: hover) {
              &:hover {
                background-color: var(--tp-button-active-color);
              }
            }
          }

          &[variant="outline"],
          &[variant="ghost"] {
            color: var(--tp-button-color);
            background-color: transparent;
          }

          &[variant="solid"],
          &[variant="text"] {
            --tp-button-active-mixer-percentage: 80%;
          }

          /* Away from what the variant has to stay readable against: the page for a text button. A system
             color follows color-scheme alone, so a palette that swaps its ends in the dark does not flip it. */
          &[variant="text"] {
            --tp-button-active-mixer-color: CanvasText;
          }

          /* And its own text for a solid one: darker under white text, lighter under black text. */
          &[variant="solid"] {
            --tp-button-active-mixer-color: color(from var(--tp-button-contrast-color) srgb calc(1 - r) calc(1 - g) calc(1 - b) / 1);

            /* Already the far end of the scale: the only visible change is towards the text. */
            &[color="contrast"] {
              --tp-button-active-mixer-color: var(--tp-button-contrast-color);
            }
          }

          &[variant="solid"] {
            /* The fill fades further, its text is faded too (--tp-button-contrast-color). */
            --tp-button-disabled-mixer-percentage: 50%;
            background-color: var(--tp-button-color);
            color: var(--tp-button-contrast-color);
          }

          &[variant="outline"] {
            border-color: var(--tp-button-color);
          }

          &[variant="text"] {
            color: var(--tp-button-color);
            background-color: transparent;

            &:active {
              color: var(--tp-button-active-color);
            }

            @media (hover: hover) {
              &:hover {
                color: var(--tp-button-active-color);
                text-decoration: underline;
              }
            }
          }
        }
      }
    `;

    adoptDocumentStyles(style);

    return style;
  })();

  /**
   * The shadow root only holds the anchor around the slot. The anchor takes no look of its own:
   * it inherits the host's flex layout and fills it, so the content is laid out as if it were the
   * host's own, with or without `href`.
   *
   * In link mode its `::after` stretches over the whole host, padding and border included, so a
   * click anywhere on the button lands on the link, and it draws the keyboard focus ring: the host
   * matches `:focus` but not `:focus-visible` while the anchor has focus.
   */
  static override styles = css`
    a {
      display: inherit;
      flex: 1 1 auto;
      align-self: stretch;
      min-width: 0;
      flex-direction: inherit;
      flex-wrap: inherit;
      align-items: inherit;
      align-content: inherit;
      justify-content: inherit;
      gap: inherit;
      color: inherit;
      cursor: inherit;
      text-decoration: none;
      outline: none;
    }

    :host([href]) {
      position: relative;
    }

    :host([href]) a::after {
      content: "";
      position: absolute;
      /* The host's default 1px border: the ring sits where the host's own ring does. */
      inset: -1px;
      border-radius: inherit;
      outline: 1px solid transparent;
      outline-offset: 1em;
      transition: outline-color 0.18s ease, outline-offset 0.18s ease;
    }

    :host([href]:not(:active)) a:focus-visible::after {
      outline-color: var(--tp-button-color);
      outline-offset: 2px;
    }
  `;

  /** The semantics of each {@link ButtonMode}: the host is the button, the anchor is the link. */
  private static readonly semantics: Record<ButtonMode, (el: ButtonElement) => ButtonSemantics> = {
    button: el => ({
      role: "button",
      ariaDisabled: String(el.#inert),
      ariaPressed: el.pressed?.toString() ?? null,
      ariaExpanded: el.popoverInvoker.ariaExpanded,
      tabindex: el.#inert ? "-1" : "0",
      anchor: { href: undefined, role: undefined, ariaDisabled: undefined },
    }),
    link: el => ({
      role: null,
      ariaDisabled: null,
      ariaPressed: null,
      ariaExpanded: null,
      tabindex: null,
      // A disabled link keeps its role but loses its href: not focusable, nothing to follow.
      // The focus is on the anchor, so an item of a menu has to be one there.
      anchor: { href: el.disabled ? undefined : el.href ?? undefined, role: el.getAttribute("role")?.match(/^menuitem\w*$/)?.[0] ?? "link", ariaDisabled: String(el.disabled) },
    }),
  };

  /** What activating the button does, per type. Without a form every type acts as `button`. */
  private static readonly activations: Record<ButtonType, (el: ButtonElement, click: MouseEvent) => void> = {
    // As on `<button>`, `commandfor` comes before `popovertarget`
    button: (el, click) => (el.commandForElement ? CommandInvoker.invoke(el) : el.popoverInvoker.invoke(click)),
    submit: el => el.form && NativeSubmitter.submit(el.form, el),
    reset: el => el.form?.reset(),
  };

  /**
   * `pressed` attribute ⇄ property: like `aria-pressed`, `"false"` is a state of its own, so a
   * plain boolean attribute cannot carry it. A missing attribute is `null` (not a toggle button).
   */
  private static readonly pressedConverter = {
    fromAttribute: (value: string | null): boolean | null => (value === null ? null : value !== "false"),
    toAttribute: (value: boolean | null): string | null => value?.toString() ?? null,
  };

  @property({ type: String, reflect: true })
  variant: ButtonVariant = "solid";

  /**
   * Native button semantics. Determines what happens to the associated form when
   * the button is activated. `submit` calls `form.requestSubmit()` with the button
   * as the submitter, `reset` calls `form.reset()`, and `button` (the default) does nothing implicit.
   */
  @property({ type: String, reflect: true })
  type: ButtonType = "button";

  /**
   * When `true`, the button is removed from the tab order, click and keyboard
   * activation are blocked, and `aria-disabled` is set on the element internals.
   */
  @property({ type: Boolean, reflect: true })
  disabled = false;

  /**
   * Toggle state, announced as `aria-pressed` through `ElementInternals`: `true` pressed, `false`
   * not pressed, `null` (the default) not a toggle button. The button does not flip it itself.
   */
  @property({ reflect: true, converter: ButtonElement.pressedConverter })
  pressed: boolean | null = null;

  /** Submit only: name of the button's entry in the form data, as `HTMLButtonElement.name`; `null` adds none. */
  @property({ type: String, reflect: true })
  name: string | null = null;

  /**
   * Submit only: value of the button's entry in the form data, and the `returnValue` of the dialog
   * its `form[method=dialog]` closes, as `HTMLButtonElement.value`. `null` keeps the dialog's `returnValue`.
   */
  @property({ type: String, reflect: true })
  value: string | null = null;

  /** Submit only: overrides the form's `action`, as the `formaction` attribute of `<button>`. */
  @property({ type: String, reflect: true })
  formAction: string | null = null;

  /** Submit only: overrides the form's `enctype`, as the `formenctype` attribute of `<button>`. */
  @property({ type: String, reflect: true })
  formEnctype: string | null = null;

  /** Submit only: overrides the form's `method`, as the `formmethod` attribute of `<button>`. */
  @property({ type: String, reflect: true })
  formMethod: string | null = null;

  /** Submit only: submits without validating the form, as `HTMLButtonElement.formNoValidate`. */
  @property({ type: Boolean, reflect: true })
  formNoValidate = false;

  /** Submit only: overrides the form's `target`, as the `formtarget` attribute of `<button>`. */
  @property({ type: String, reflect: true })
  formTarget: string | null = null;

  /**
   * Id of the popover the button opens and closes, as the `popovertarget` attribute of `<button>`.
   * Not for a link, nor for a `submit` or `reset` button that has a form: that one acts on the form only.
   */
  @property({ type: String, reflect: true })
  popoverTarget: string | null = null;

  /** What the button does to its popover: `show`, `hide`, or `toggle` (also for `null`), as `popovertargetaction` of `<button>`. */
  @property({ type: String, reflect: true })
  popoverTargetAction: string | null = null;

  /**
   * What the button tells the element of {@link commandFor}, as the `command` attribute of `<button>`:
   * `show-modal`, `close` or `request-close` for a dialog, or a command of your own that starts with `--`.
   */
  @property({ type: String, reflect: true })
  command: string | null = null;

  /**
   * Id of the element the {@link command} is for, as the `commandfor` attribute of `<button>`. Not for a
   * link, nor for a `submit` or `reset` button that has a form: that one acts on the form only.
   */
  @property({ type: String, reflect: true })
  commandFor: string | null = null;

  /**
   * Makes the button a link to this URL: a real `<a href>` wraps the content, and the browser
   * navigates on activation. `null` (the default) is a button.
   */
  @property({ type: String, reflect: true })
  href: string | null = null;

  /** Link only: where to open {@link href}, as `HTMLAnchorElement.target`. */
  @property({ type: String, reflect: true })
  target: string | null = null;

  /** Link only: the link types of {@link href}, as `HTMLAnchorElement.rel`. */
  @property({ type: String, reflect: true })
  rel: string | null = null;

  /** Link only: downloads {@link href} under this suggested file name (`""` for the URL's), as `HTMLAnchorElement.download`. */
  @property({ type: String, reflect: true })
  download: string | null = null;

  readonly #internals: ElementInternals;

  /** Makes `Enter` in the form's fields click this button while it is the form's default button. */
  readonly #implicitSubmission = new ImplicitSubmissionController(this);

  /** Opens and closes the popover of `popovertarget`. */
  private readonly popoverInvoker = new PopoverInvoker(this);

  /** The popover set through {@link popoverTargetElement}; counts while `popovertarget` is empty, as on `<button>`. */
  #assignedPopover: HTMLElement | null = null;

  /** The element set through {@link commandForElement}; counts while `commandfor` is empty, as on `<button>`. */
  #assignedCommandFor: HTMLElement | null = null;

  /** The host's `role` too: in link mode the anchor takes over that of a menu item. */
  static override get observedAttributes(): string[] {
    return [...super.observedAttributes, "role"];
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    super.attributeChangedCallback(name, old, value);

    if (name === "role") this.requestUpdate();
  }

  constructor() {
    super();
    this.#internals = this.attachInternals();
    this.#internals.role = "button";
    // The host's first click listener, also for clicks on the content: a disabled button lets no other one run.
    this.addEventListener("click", this.#handleClick, { capture: true });
    new KeyboardActivation(this);
  }

  /** The form this button is associated with, if any. Mirrors `HTMLButtonElement.form`. */
  get form(): HTMLFormElement | null {
    return this.#internals.form;
  }

  /**
   * The element of {@link popoverTarget}, as `HTMLButtonElement.popoverTargetElement`. Set it for a popover
   * without an id, or one outside the button's shadow root.
   */
  get popoverTargetElement(): HTMLElement | null {
    return this.#elementOf(this.popoverTarget, this.#assignedPopover);
  }

  set popoverTargetElement(popover: HTMLElement | null) {
    this.#assignedPopover = popover;
    this.popoverTarget = popover && "";
    this.requestUpdate();
  }

  /**
   * The element of {@link commandFor}, as `HTMLButtonElement.commandForElement`. Set it for an element
   * without an id, or one outside the button's shadow root.
   */
  get commandForElement(): HTMLElement | null {
    return this.#elementOf(this.commandFor, this.#assignedCommandFor);
  }

  set commandForElement(element: HTMLElement | null) {
    this.#assignedCommandFor = element;
    this.commandFor = element && "";
  }

  /** The element an attribute names by `id` in the button's root; an empty id stands for the `assigned` element. */
  #elementOf(id: string | null, assigned: HTMLElement | null): HTMLElement | null {
    if (id === "") return assigned;

    return id === null ? null : (this.getRootNode() as Document | ShadowRoot).querySelector<HTMLElement>(`#${CSS.escape(id)}`);
  }

  /** Called by the browser when the form owner changes; the update lets the implicit submission follow it. */
  formAssociatedCallback(): void {
    this.requestUpdate();
  }

  /** Called by the browser when the button, or a fieldset around it, is disabled or enabled. */
  formDisabledCallback(): void {
    this.requestUpdate();
  }

  /**
   * Whether the button does nothing: `disabled`, or inside a disabled `<fieldset>`. `:disabled` also
   * matches the button's own attribute, which follows the property only after an update.
   */
  get #inert(): boolean {
    return this.disabled || (!this.hasAttribute("disabled") && this.mode === "button" && this.matches(":disabled"));
  }

  /** `button` without {@link href}, `link` with it. */
  get mode(): ButtonMode {
    return this.href === null ? "button" : "link";
  }

  /** The semantics of the current {@link mode}. */
  get #semantics(): ButtonSemantics {
    return ButtonElement.semantics[this.mode](this);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // Before the first render, which is a microtask away: the button can take the focus (`focus()`,
    // `autofocus` in a dialog opened in the same task) as soon as it is in the document.
    this.#applyHostSemantics();
  }

  protected override updated(changed: Map<string, unknown>): void {
    super.updated?.(changed);
    this.#applyHostSemantics();
  }

  /** Applies the host part of the current {@link ButtonSemantics}: on connect and after every update. */
  #applyHostSemantics(): void {
    const { role, ariaDisabled, ariaPressed, ariaExpanded, tabindex } = this.#semantics;

    this.#internals.role = role;
    this.#internals.ariaDisabled = ariaDisabled;
    this.#internals.ariaPressed = ariaPressed;
    this.#internals.ariaExpanded = ariaExpanded;
    ButtonElement.setAttributeOrRemove(this, "tabindex", tabindex);
  }

  /** Sets `name` to `value`, or removes it for `null`: the attribute form of a nullable value. */
  private static setAttributeOrRemove(element: Element, name: string, value: string | null): void {
    if (value === null) {
      element.removeAttribute(name);
    } else {
      element.setAttribute(name, value);
    }
  }

  #handleClick = (event: MouseEvent): void => {
    if (this.#inert) {
      event.preventDefault();
      event.stopImmediatePropagation();

      return;
    }

    afterDispatch(event, () => this.#activate(event));
  };

  /**
   * Submits or resets the form, or else sends the command or invokes the popover. The state is read here: a listener of the
   * click may have changed it.
   */
  #activate(click: MouseEvent): void {
    if (this.#inert || this.mode === "link") return;

    ButtonElement.activations[this.form ? this.type : "button"]?.(this, click);
  }

  protected override render() {
    const { href, role, ariaDisabled } = this.#semantics.anchor;

    return html`<a
      part="link"
      href=${ifDefined(href)}
      target=${ifDefined(this.target ?? undefined)}
      rel=${ifDefined(this.rel ?? undefined)}
      download=${ifDefined(this.download ?? undefined)}
      role=${ifDefined(role)}
      aria-disabled=${ifDefined(ariaDisabled)}
    ><slot></slot></a>`;
  }
}

if (!customElements.get("tp-button")) customElements.define("tp-button", ButtonElement);
