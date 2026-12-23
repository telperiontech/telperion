import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SitemapOptions } from '@osw/build';
// Relative: `@osw/docs` also exports React components, which don't load in the webpack config's Node context
import { overviewTitle, pageTitle } from '../../osw/kit/docs/src/meta/page-title';
import type { DocsModel } from './src/model/types';
import { BASE_PATH } from './src/Docs/base-path';

const MODEL = join(__dirname, 'src/generated/docs-model.json');

/** The overview and one URL per page of the generated model */
export const sitemap: SitemapOptions = {
	pages: () => {
		const model = JSON.parse(readFileSync(MODEL, 'utf8')) as DocsModel;

		return [
			{ path: BASE_PATH, title: overviewTitle(model.name) },
			...model.pages.map((page) => ({
				path: `${BASE_PATH}/${page.slug}`,
				title: pageTitle(page.title, model.name),
				description: page.summary,
			})),
		];
	},
	dependencies: [MODEL],
};
