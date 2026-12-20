import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { markdownModule, type MarkdownModuleOptions } from './markdown-module';
import type { RenderedMarkdown, RenderMarkdownOptions } from './render-markdown';
import { renderMarkdownFiles } from './render-markdown-files';

/**
 * Options of {@link writeMarkdownModule}
 *
 * @typeParam K The documents' names
 */
export interface WriteMarkdownModuleOptions<K extends string> extends MarkdownModuleOptions, RenderMarkdownOptions {
  /** A Markdown file per document name */
  files: Readonly<Record<K, string>>;

  /** Where the module is written, e.g. `src/app/legal/legal-documents.generated.ts`; missing folders are made */
  outFile: string;
}

/**
 * What {@link writeMarkdownModule} wrote
 *
 * @typeParam K The documents' names
 */
export interface WrittenMarkdownModule<K extends string> {
  /** The rendered documents */
  documents: Record<K, RenderedMarkdown>;

  /** The file written */
  file: string;
}

/**
 * Renders Markdown files and writes them as a TypeScript module that exports `{ [name]: { html, draft } }`, for a
 * prerendered site to import: {@link renderMarkdownFiles}, then {@link markdownModule}. Run it before the build.
 *
 * ```typescript
 * import { writeMarkdownModule } from '@telperion/node-utils/markdown';
 *
 * await writeMarkdownModule({
 *   files: { privacy: 'docs/privacy-policy.md', terms: 'docs/terms.md' },
 *   outFile: 'src/app/legal/legal-documents.generated.ts',
 *   exportName: 'LEGAL_DOCUMENTS',
 *   type: { name: 'LegalDocuments', from: './legal-document.model' },
 * });
 * ```
 *
 * Requires `marked` (16 or later) in your project.
 *
 * @typeParam K The documents' names
 * @param options The files, the module's path and the options of {@link renderMarkdown} and {@link markdownModule}
 * @returns The rendered documents and the written file
 */
export async function writeMarkdownModule<K extends string>({ files, outFile, draftMarker, extensions, ...module }: WriteMarkdownModuleOptions<K>): Promise<WrittenMarkdownModule<K>> {
  const documents = await renderMarkdownFiles(files, { draftMarker, extensions });

  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, markdownModule(documents, module));

  return { documents, file: outFile };
}
