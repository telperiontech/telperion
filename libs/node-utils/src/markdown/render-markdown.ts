import { Marked, type MarkedExtension } from 'marked';

/**
 * Options of {@link renderMarkdown}
 */
export interface RenderMarkdownOptions {
  /**
   * What a draft starts with (whitespace before it is ignored)
   *
   * @default '<!-- draft -->'
   */
  draftMarker?: string;

  /** `marked` extensions, applied after GitHub Flavored Markdown; they must render synchronously */
  extensions?: readonly MarkedExtension[];
}

/**
 * A Markdown document rendered by {@link renderMarkdown}
 */
export interface RenderedMarkdown {
  /** The document as HTML, without its HTML comments */
  html: string;

  /** Whether the source starts with the draft marker, e.g. to show a notice and keep the page out of search engines */
  draft: boolean;
}

const HTML_COMMENTS = /<!--[\s\S]*?-->/g;

/**
 * Renders Markdown (GitHub Flavored) into HTML at build time, e.g. legal texts kept as Markdown in the repo and
 * shown by a prerendered site. HTML comments are notes for editors and are dropped, also inside code blocks; a
 * source that starts with `<!-- draft -->` is a draft.
 *
 * ```typescript
 * import { renderMarkdown } from '@telperion/node-utils/markdown';
 *
 * renderMarkdown('<!-- draft -->\n# Privacy\n\n<!-- TODO: legal review -->We keep nothing.');
 * // { html: '<h1>Privacy</h1>\n<p>We keep nothing.</p>', draft: true }
 * ```
 *
 * Requires `marked` (16 or later) in your project.
 *
 * @param source The Markdown text; Windows line endings are read as `\n`
 * @param options The draft marker and `marked` extensions
 * @returns The HTML, trimmed, and whether it is a draft
 */
export function renderMarkdown(source: string, { draftMarker = '<!-- draft -->', extensions = [] }: RenderMarkdownOptions = {}): RenderedMarkdown {
  const text = source.replaceAll('\r\n', '\n');

  return {
    html: new Marked({ gfm: true }, ...extensions).parse(text.replace(HTML_COMMENTS, ''), { async: false }).trim(),
    draft: text.trimStart().startsWith(draftMarker),
  };
}
