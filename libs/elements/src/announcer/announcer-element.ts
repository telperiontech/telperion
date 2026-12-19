import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A polite live region that says each announcement to screen readers.
     *
     * @example
     * <tp-announcer message="Saved"></tp-announcer>
     */
    "tp-announcer": AnnouncerElement;
  }
}

/** One announcement: a new object each time, so the same text said twice is a new node and is read twice */
interface Announcement {
  readonly text: string;
}

/**
 * `<tp-announcer>` &mdash; a polite live region (`role="status"`) that says each announcement to screen
 * readers: "Saved", "3 results", "Moved to column 2".
 *
 * The region stays in the page, and every announcement renders as a new node, which screen readers read
 * out, also when the text is the same as before. Set `message` (each new value is announced) or call
 * `announce(text)` (every call is announced, a repeat too). The text is visually hidden unless `visible` is
 * set.
 *
 * The host gets `role="status"`, `aria-live="polite"` and `aria-atomic="true"` unless it already has them,
 * so `aria-live="assertive"` makes it interrupt.
 *
 * @element tp-announcer
 *
 * @attr {string} [message=""] - The latest announcement; every new value is said.
 * @attr {boolean} [visible=false] - Shows the text on screen too.
 *
 * @csspart message - The node of the current announcement.
 *
 * @example
 * ```html
 * <tp-announcer id="status"></tp-announcer>
 * <script>
 *   document.querySelector("#status").announce("Saved");
 * </script>
 * ```
 */
export class AnnouncerElement extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }

    :host(:not([visible])) {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }

    :host([hidden]) {
      display: none;
    }
  `;

  /** The attributes that make the host a polite live region, unless the page set them otherwise */
  static readonly #REGION: Readonly<Record<string, string>> = {
    role: "status",
    "aria-live": "polite",
    "aria-atomic": "true",
  };

  /** The latest announcement; every new value is said. */
  @property() message = "";

  /** Shows the text on screen too. */
  @property({ type: Boolean, reflect: true }) visible = false;

  @state() private announcement: Announcement | undefined;

  /** Says `text`, also when it is the text said last. */
  announce(text: string): void {
    this.announcement = { text };
  }

  override connectedCallback(): void {
    super.connectedCallback();

    Object.entries(AnnouncerElement.#REGION)
      .filter(([name]) => !this.hasAttribute(name))
      .forEach(([name, value]) => this.setAttribute(name, value));
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    [this.message]
      .filter(message => changed.has("message") && message !== "")
      .forEach(message => this.announce(message));
  }

  protected override render(): unknown {
    const announcement = this.announcement;

    return announcement ? keyed(announcement, html`<span part="message">${announcement.text}</span>`) : nothing;
  }
}

if (!customElements.get("tp-announcer")) customElements.define("tp-announcer", AnnouncerElement);
