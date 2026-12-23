// Relative, not `@osw/docs`: its index pulls in React, and the sitemap runs this in Node
import { plainText } from '../../../docs/src/markdown/plain-text';
import { overviewTitle, pageTitle } from '../../../docs/src/meta/page-title';
import type { DocsCategory, DocsEntry } from '../model/types';

/** Title and meta description of a page; without a description the library's own is used */
export interface PageMeta {
	title: string;
	description?: string;
}

/** The page meta of an API docs remote, shared by its pages (browser) and `apiSitemap` (build) */
export const pageMeta = {
	overview: (library: string): PageMeta => ({ title: overviewTitle(library) }),
	guide: (library: string, guide: { title: string; summary?: string }): PageMeta => ({
		title: pageTitle(guide.title, library),
		description: guide.summary,
	}),
	category: (library: string, category: DocsCategory): PageMeta => ({
		title: pageTitle(category.title, library),
		description: category.description,
	}),
	entry: (library: string, entry: DocsEntry): PageMeta => ({
		title: pageTitle(entry.primary.name, library),
		description: plainText(entry.primary.summary),
	}),
};
