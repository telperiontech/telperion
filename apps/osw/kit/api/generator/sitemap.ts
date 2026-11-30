import { readFileSync } from 'node:fs';
import type { SitemapOptions } from '../../build/src/sitemap';
import { guidePath } from '../src/config/guide-path';
import type { DocsModel } from '../src/model/types';

/**
 * Sitemap of an API docs remote: overview, category and entry pages from its generated
 * docs model (`generate-model` runs before the build), and the pages of `guideIds`.
 */
export function apiSitemap(basePath: string, modelPath: string, guideIds: readonly string[] = []): SitemapOptions {
	return {
		dependencies: [modelPath],
		paths: () => {
			const model: DocsModel = JSON.parse(readFileSync(modelPath, 'utf8'));

			return [
				basePath,
				...guideIds.map((id) => guidePath(basePath, id)),
				...model.categories.map((category) => `${basePath}/${category.id}`),
				...model.entries.map((entry) => `${basePath}/${entry.id}`),
			];
		},
	};
}
