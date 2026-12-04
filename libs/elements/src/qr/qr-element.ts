import { html, LitElement, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import type { BitMatrix, create } from "qrcode";

import { qrStyles } from "./styles";
import type { QrErrorCorrection, QrErrorEventDetail } from "./types";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A QR code for `value`, drawn as a crisp SVG whose width comes from CSS.
     * The `qrcode` encoder loads lazily, on the first non-empty value.
     *
     * @example
     * ```html
     * <tp-qr value="https://example.com/pair?code=123" label="Pairing link"></tp-qr>
     * ```
     */
    "tp-qr": QrElement;
  }
}

/** A drawn symbol (module count and the dark-module path), or why nothing could be drawn. */
type QrSymbol = { size: number; path: string } | { error: string };

/**
 * `<tp-qr>` &mdash; a QR code for `value`, drawn as SVG.
 *
 * - **Crisp at any size**: one `<path>` for the dark modules with
 *   `shape-rendering="crispEdges"`. The width comes from CSS (the host is
 *   `10em` wide by default); the height follows the square `viewBox`.
 * - **Lazy**: the `qrcode` package (used only to build the module matrix) is
 *   `import()`ed on the first non-empty `value`, so pages without a QR code
 *   never download it.
 * - **Reactive**: changing `value`, `error-correction` or `margin` redraws it.
 * - **Errors**: a value that does not fit the error correction level draws
 *   nothing and fires `error`; it never throws.
 * - **Colors**: black on white by default, the contrast scanners read. Inverted
 *   (light on dark) or low-contrast colors may not scan.
 *
 * @element tp-qr
 *
 * @attr {string} [value=""] - The text to encode (a URL, an `otpauth://` link, …). Empty draws nothing.
 * @attr {string} [label=""] - Accessible name. When set, the code is exposed as one image (`role="img"`) with this name; otherwise it is hidden from assistive technology.
 * @attr {"L" | "M" | "Q" | "H"} [error-correction="M"] - Error correction level: `L` ~7%, `M` ~15%, `Q` ~25%, `H` ~30% of the symbol may be damaged.
 * @attr {number} [margin=4] - Quiet zone around the code, in modules. 4 is the minimum the QR spec asks for.
 *
 * @fires error - When `value` cannot be encoded (too long for the error correction level) or the encoder fails to load. `detail: { error }` holds the message. Does not bubble, like a native `error` event.
 *
 * @csspart svg - The drawn `<svg>`.
 *
 * @cssprop --tp-qr-color - Color of the dark modules. Defaults to `black`.
 * @cssprop --tp-qr-background - Color of the light modules and the quiet zone. Defaults to `white`.
 *
 * @example
 * ```html
 * <tp-qr value="otpauth://totp/Example:alice?secret=JBSWY3DPEHPK3PXP" label="Authenticator setup code"></tp-qr>
 * <tp-qr value="https://example.com" error-correction="H" style="width: 240px"></tp-qr>
 * ```
 */
export class QrElement extends LitElement {
  static override styles = qrStyles;

  static #encoder?: Promise<typeof create>;

  /** The text to encode. Empty draws nothing. */
  @property()
  value = "";

  /** Accessible name of the code. */
  @property()
  label = "";

  /** Error correction level. */
  @property({ attribute: "error-correction" })
  errorCorrection: QrErrorCorrection = "M";

  /** Quiet zone around the code, in modules. */
  @property({ type: Number })
  margin = 4;

  /** `QRCode.create`, once the `qrcode` package has loaded. */
  @state()
  private encode?: typeof create;

  /** Derived from `value`, `errorCorrection` and `encode`. */
  @state()
  private symbol?: QrSymbol;

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("value") && this.value && !this.encode) {
      QrElement.#loadEncoder().then(
        encode => (this.encode = encode),
        (error: unknown) => (this.symbol = { error: QrElement.#message(error) }),
      );
    }

    if (changed.has("value") || changed.has("errorCorrection") || changed.has("encode" as keyof QrElement)) {
      this.symbol = this.#draw();
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("symbol" as keyof QrElement) && this.symbol && "error" in this.symbol) {
      this.dispatchEvent(new CustomEvent<QrErrorEventDetail>("error", { detail: { error: this.symbol.error } }));
    }
  }

  protected override render(): unknown {
    const symbol = this.symbol;

    if (!symbol || "error" in symbol) return nothing;

    const margin = this.margin;
    const extent = symbol.size + 2 * margin;
    const labelled = !!this.label;

    return html`<svg
      part="svg"
      viewBox="${-margin} ${-margin} ${extent} ${extent}"
      shape-rendering="crispEdges"
      role=${labelled ? "img" : nothing}
      aria-label=${labelled ? this.label : nothing}
      aria-hidden=${labelled ? nothing : "true"}
    ><rect class="background" x=${-margin} y=${-margin} width=${extent} height=${extent}></rect><path class="modules" d=${symbol.path}></path></svg>`;
  }

  #draw(): QrSymbol | undefined {
    if (!this.value || !this.encode) return undefined;

    try {
      const { modules } = this.encode(this.value, { errorCorrectionLevel: this.errorCorrection });

      return { size: modules.size, path: QrElement.#path(modules) };
    } catch (error) {
      return { error: QrElement.#message(error) };
    }
  }

  /**
   * `QRCode.create`, imported on first use from the matrix builder alone (the package entry also
   * pulls in Node-only renderers). A failed load is retried on the next call.
   */
  static #loadEncoder(): Promise<typeof create> {
    return (QrElement.#encoder ??= import("qrcode/lib/core/qrcode.js").then(
      module => module.default.create,
      (error: unknown) => {
        QrElement.#encoder = undefined;

        throw error;
      },
    ));
  }

  /** One subpath per horizontal run of dark modules, in module units (origin at the top-left module). */
  static #path(modules: BitMatrix): string {
    const indices = Array.from({ length: modules.size }, (_, index) => index);

    return indices
      .map(y => indices.map(x => (modules.get(y, x) ? "1" : "0")).join(""))
      .flatMap((row, y) => [...row.matchAll(/1+/g)].map(({ index, 0: run }) => `M${index} ${y}h${run.length}v1h-${run.length}z`))
      .join("");
  }

  static #message(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}

if (!customElements.get("tp-qr")) customElements.define("tp-qr", QrElement);
