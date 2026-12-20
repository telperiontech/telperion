import { readFile } from 'node:fs/promises';

import { type RenderedMarkdown, renderMarkdown, type RenderMarkdownOptions } from './render-markdown';

/**
 * Reads Markdown files and renders each with {@link renderMarkdown}
 *
 * ```typescript
 * import { renderMarkdownFiles } from '@telperion/node-utils/markdown';
 *
 * const documents = await renderMarkdownFiles({ privacy: 'docs/privacy-policy.md', terms: 'docs/terms.md' });
 * // { privacy: { html: '<h1>Privacy</h1>…', draft: false }, terms: { html: '…', draft: true } }
 * ```
 *
 * Requires `marked` (16 or later) in your project.
 *
 * @typeParam K The documents' names
 * @param files A path per document name
 * @param options Options of {@link renderMarkdown}
 * @returns The rendered documents under the same names, in the same order
 */
export async function renderMarkdownFiles<K extends string>(files: Readonly<Record<K, string>>, options: RenderMarkdownOptions = {}): Promise<Record<K, RenderedMarkdown>> {
  const entries = Object.entries<string>(files);
  const sources = await Promise.all(entries.map(([, path]) => readFile(path, 'utf8')));

  return Object.fromEntries(entries.map(([name], index) => [name, renderMarkdown(sources[index], options)])) as Record<K, RenderedMarkdown>;
}
