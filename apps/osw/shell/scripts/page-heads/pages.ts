import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SitemapOptions, SitemapPage } from '@osw/build';
import { libraries } from '../../../home/src/Home/data/libraries';
import { SITE_DESCRIPTION } from '../../../kit/docs/src/meta/page-title';
import type { PageHead } from './render-head';

export interface Page extends PageHead {
	/** Path on the shell, e.g. `/js-utils/array/difference` */
	path: string;
}

const WORKSPACE_ROOT = join(__dirname, '../../../../..');
const remotes: { name: string }[] = JSON.parse(readFileSync(join(__dirname, '../../config/remotes.json'), 'utf8'));
/** Where a remote's project can be: a library's or an app's docs, or an osw app (home) */
const projectRoots = (name: string): string[] => [`libs/${name}/docs-app`, `apps/${name}/docs-app`, `apps/osw/${name}`];

function sitemapFile(name: string): string {
	const file = projectRoots(name)
		.map((root) => join(WORKSPACE_ROOT, root, 'sitemap.ts'))
		.find((path) => existsSync(path));

	if (!file) throw new Error(`Remote "${name}" has no sitemap.ts in ${projectRoots(name).join(', ')}`);

	return file;
}

/** What the home catalog says about a remote's library; the site's description for home itself */
export const libraryDescription = (name: string): string =>
	libraries
		.filter((library) => library.docsPath === `/${name}`)
		.map((library) => `${library.tagline}. ${library.description}`)
		.concat(SITE_DESCRIPTION)[0];

/** Pages with a description each, on one line; the first of two pages with the same path wins */
export function toPages(pages: Iterable<SitemapPage>, defaultDescription: string): Page[] {
	const byPath = new Map(
		[...pages].reverse().map(({ path, title, description }) => [
			path,
			{ path, title, description: description?.replace(/\s+/g, ' ').trim() || defaultDescription },
		])
	);

	return [...byPath.values()].reverse();
}

/** Every page of the site, from the `sitemap.ts` of each remote in `config/remotes.json` */
export async function sitePages(): Promise<Page[]> {
	const pages = await Promise.all(
		remotes.map(async ({ name }) => {
			const { sitemap }: { sitemap: SitemapOptions } = await import(sitemapFile(name));

			return toPages(sitemap.pages(), libraryDescription(name));
		})
	);

	return pages.flat();
}
