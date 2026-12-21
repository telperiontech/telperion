import { uniquify } from '@telperion/js-utils/array/uniquify';

/**
 * A style {@link adoptStyles} accepts: a constructed `CSSStyleSheet`, or anything that exposes one
 * as `styleSheet`, such as a Lit `css` result.
 */
export type AdoptableStyle = CSSStyleSheet | { readonly styleSheet?: CSSStyleSheet };

/**
 * Adopts styles into a root's constructed stylesheets (`adoptedStyleSheets`): the document, or a
 * shadow root. Pass `element.getRootNode()` to style an element in whatever root it is in, since
 * document styles do not reach into a shadow root.
 *
 * - A sheet that is already adopted is not added again, so repeated calls are harmless.
 * - Constructed stylesheets add no `<style>` node and are not subject to a Content-Security-Policy
 *   `style-src` directive.
 * - Does nothing for a node that has no stylesheets (an element of a detached tree, which is its own
 *   root), where constructable stylesheets are unavailable (jsdom), or for a style that gives no
 *   sheet (Lit's `css` in jsdom).
 *
 * ```ts
 * import { css } from 'lit';
 * import { adoptStyles } from '@telperion/dom-utils/style/adopt-styles';
 *
 * const styles = css`my-icon { display: inline-block; }`;
 *
 * // In connectedCallback of a light-DOM element: its rules reach it inside shadow roots too
 * adoptStyles(this.getRootNode(), styles);
 * ```
 */
export function adoptStyles(root: Node, ...styles: AdoptableStyle[]): void {
  const scope = root as Node & { adoptedStyleSheets?: CSSStyleSheet[] };

  if (!scope.adoptedStyleSheets) return;

  const sheets = styles
    .map(style => ('styleSheet' in style ? style.styleSheet : style))
    .filter((sheet): sheet is CSSStyleSheet => !!sheet);

  scope.adoptedStyleSheets = uniquify([...scope.adoptedStyleSheets, ...sheets]);
}
