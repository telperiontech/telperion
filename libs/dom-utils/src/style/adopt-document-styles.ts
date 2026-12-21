import { type AdoptableStyle, adoptStyles } from '@telperion/dom-utils/style/adopt-styles';

export type { AdoptableStyle } from '@telperion/dom-utils/style/adopt-styles';

/**
 * Adopts styles into the document as constructed stylesheets (`document.adoptedStyleSheets`):
 * {@link adoptStyles} with the document as the root.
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
  if (typeof document === 'undefined') return;

  adoptStyles(document, ...styles);
}
