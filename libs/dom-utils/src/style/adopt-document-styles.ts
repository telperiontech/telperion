import { uniquify } from '@telperion/js-utils/array/uniquify';

/**
 * A style {@link adoptDocumentStyles} accepts: a constructed `CSSStyleSheet`, or anything that
 * exposes one as `styleSheet`, such as a Lit `css` result.
 */
export type AdoptableStyle = CSSStyleSheet | { readonly styleSheet?: CSSStyleSheet };

/**
 * Adopts styles into the document as constructed stylesheets (`document.adoptedStyleSheets`).
 *
 * - A sheet that is already adopted is not added again, so repeated calls are harmless.
 * - Constructed stylesheets add no `<style>` node to the page and are not subject to a
 *   Content-Security-Policy `style-src` directive.
 * - Does nothing where constructable stylesheets are unavailable (no `document`, no
 *   `document.adoptedStyleSheets`, or a style that gives no sheet, as Lit's `css` does in jsdom).
 *
 * ```ts
 * import { css } from 'lit';
 * import { adoptDocumentStyles } from '@telperion/dom-utils/style/adopt-document-styles';
 *
 * adoptDocumentStyles(css`my-element { display: block; }`);
 * ```
 */
export function adoptDocumentStyles(...styles: AdoptableStyle[]): void {
  if (typeof document === 'undefined' || !document.adoptedStyleSheets) return;

  const sheets = styles
    .map(style => ('styleSheet' in style ? style.styleSheet : style))
    .filter((sheet): sheet is CSSStyleSheet => !!sheet);

  document.adoptedStyleSheets = uniquify([...document.adoptedStyleSheets, ...sheets]);
}
