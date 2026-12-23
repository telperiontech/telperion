/**
 * Writes one HTML file per page into the shell's production build: `<page>/index.html`, the built
 * `index.html` with the page's title, description and link preview tags. Runs after `build/app` and
 * every docs remote's `generate-model`.
 *
 * Usage: SWC_NODE_PROJECT=tsconfig.base.json node -r @swc-node/register apps/osw/shell/scripts/page-heads/main.ts
 *   (`SWC_NODE_PROJECT` applies the tsconfig paths the remotes' `sitemap.ts` files import with)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { sitePages } from './pages';
import { renderHead } from './render-head';

const OUT_DIR = join(__dirname, '../../../../../dist/osw/shell');

async function main(): Promise<void> {
	const template = readFileSync(join(OUT_DIR, 'index.html'), 'utf8');
	const pages = await sitePages();

	pages.forEach((page) => {
		const file = join(OUT_DIR, page.path, 'index.html');

		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, renderHead(template, page));
	});
	console.log(`page-heads: ${pages.length} pages → ${OUT_DIR}`);
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
