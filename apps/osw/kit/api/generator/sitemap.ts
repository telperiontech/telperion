import { readFileSync } from 'node:fs';
import type { SitemapOptions } from '../../build/src/sitemap';
import { guidePath } from '../src/config/guide-path';
import type { DocsModel } from '../src/model/types';
import { pageMeta } from '../src/routing/page-meta';

/** What the sitemap needs of an `ApiGuide`; the remote's React-free guide catalog has it */
type SitemapGuide = { id: string; title: string; summary?: string };

/**
 * Sitemap of an API docs remote: the overview, the `guides`, and the entry and category pages from
 * its generated docs model (`generate-model` runs before the build). In `resolveRoute`'s order, so a
 * path that is both an entry and a category has the entry's title.
 */
export function apiSitemap(basePath: string, modelPath: string, guides: readonly SitemapGuide[] = []): SitemapOptions {
	/** The remote's `name` in `createApiDocs` is its mount path */
	const library = basePath.slice(1);

	return {
		dependencies: [modelPath],
		pages: () => {
			const model: DocsModel = JSON.parse(readFileSync(modelPath, 'utf8'));

			return [
				{ path: basePath, ...pageMeta.overview(library) },
				...guides.map((guide) => ({ path: guidePath(basePath, guide.id), ...pageMeta.guide(library, guide) })),
				...model.entries.map((entry) => ({ path: `${basePath}/${entry.id}`, ...pageMeta.entry(library, entry) })),
				...model.categories.map((category) => ({ path: `${basePath}/${category.id}`, ...pageMeta.category(library, category) })),
			];
		},
	};
}
