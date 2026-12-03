import type { CSSResultOrNative } from "lit";
import { uniquify } from "@telperion/js-utils/array/uniquify";

/**
 * Adopts light-DOM styles into the document as constructed stylesheets.
 *
 * Elements that render into the light DOM (or need document-level rules such as
 * `@property`) call this once at class definition time. A sheet that is already
 * adopted is not added again, so repeated calls are harmless.
 *
 * Constructed stylesheets add no `<style>` node to the page and are not subject to
 * a Content-Security-Policy `style-src` directive. Where constructable stylesheets
 * are unavailable (e.g. jsdom), Lit gives no sheet for a `css` result and nothing
 * is adopted.
 */
export function adoptDocumentStyles(...styles: CSSResultOrNative[]): void {
  if (typeof document === "undefined" || !document.adoptedStyleSheets) return;

  const sheets = styles
    .map(style => (style instanceof CSSStyleSheet ? style : style.styleSheet))
    .filter((sheet): sheet is CSSStyleSheet => !!sheet);

  document.adoptedStyleSheets = uniquify([...document.adoptedStyleSheets, ...sheets]);
}
