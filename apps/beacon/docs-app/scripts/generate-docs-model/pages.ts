import type { NavGroup, Page, PageKind } from '../../src/model/types';
import { BASE_PATH } from '../../src/Docs/base-path';
import { exampleId } from '../../src/model/ids';
import { rewriteMarkdown, summaryOf, withoutFirstTable, type LinkContext, type Readme, type Section } from '../../../../../apps/osw/kit/build/src/docs-model/readme';
import { headingId } from '../../../../../apps/osw/kit/docs/src/markdown/heading-id';

/** README sections whose table is replaced by a reference generated from Go */
const GENERATED_TABLES: Record<string, PageKind> = { settings: 'env', commands: 'cli', 'automation-api': 'api', 'mcp-server': 'mcp' };
/** README sections whose `###` subsections are pages of their own */
const SPLIT_SECTIONS = new Set(['api']);
/** Page titles that differ from the README heading (the API section keeps the admin API once split) */
const TITLES: Record<string, string> = { api: 'Admin API' };
const API_ORDER = ['api', 'automation-api', 'mcp-server', 'cli-client'];
/** Reference pages with no README section: the body comes from Go, the intro is written here */
const EXTRA_PAGES: Omit<Page, 'summary' | 'headings'>[] = [
	{
		slug: 'config-keys',
		title: 'Config keys',
		kind: 'config-file',
		markdown: `Every key of the YAML file that Beacon applies at every start (\`BEACON_CONFIG\`) and with \`beacon apply\`. Unknown keys are errors. How the file is written and what it binds: [Config file](${BASE_PATH}/config-file).`,
	},
	{
		slug: 'examples',
		title: 'Examples',
		kind: 'examples',
		markdown: `Files to start from. Copy them next to the server and follow the [Quick start](${BASE_PATH}/quick-start).`,
	},
];
const REFERENCE_ORDER = ['settings', 'commands', 'config-keys'];
/** Summaries of generated pages whose README section is only a table */
const FALLBACK_SUMMARIES: Partial<Record<PageKind, string>> = { env: "The server's environment variables, with their defaults." };

export const pagePath = (slug: string) => `${BASE_PATH}/${slug}`;

/** A file below `examples/` on the examples page, or the page itself for `''` */
export const exampleRoute = (file: string) => (file ? `${pagePath('examples')}#${exampleId(file)}` : pagePath('examples'));

/**
 * The README with the `###` subsections of `SPLIT_SECTIONS` as sections of their own, right
 * after their parent: the API section's Automation API, MCP server and CLI client each get a page.
 */
export function splitSubsections({ intro, sections }: Readme): Readme {
	return {
		intro,
		sections: sections.flatMap((section) => {
			if (!SPLIT_SECTIONS.has(section.slug)) return [section];

			const [own, ...subsections] = section.body.split(/^### /m);
			const children = subsections.map((chunk): Section => {
				const [titleLine, ...lines] = chunk.split('\n');
				const title = titleLine.trim();

				return { title, slug: headingId(title), body: lines.join('\n').trim(), headings: [] };
			});

			return [{ ...section, body: own.trim(), headings: [] }, ...children];
		}),
	};
}

/** Section and subsection anchors of the README → docs routes */
export function anchorRoutes(sections: Section[]): Map<string, string> {
	return new Map(
		sections.flatMap(({ slug, headings }) => [[slug, pagePath(slug)] as const, ...headings.map(({ id }) => [id, `${pagePath(slug)}#${id}`] as const)]),
	);
}

/** One page per README section plus the generated references, and the sidebar groups */
export function buildPages({ sections }: Readme, links: LinkContext): { pages: Page[]; nav: NavGroup[] } {
	const readmePages: Page[] = sections.map(({ slug, title, body, headings }) => {
		const kind = GENERATED_TABLES[slug] ?? 'guide';
		const markdown = rewriteMarkdown(kind === 'guide' ? body : withoutFirstTable(body), links);

		return { slug, title: TITLES[slug] ?? title, kind, markdown, summary: summaryOf(markdown) || (FALLBACK_SUMMARIES[kind] ?? ''), headings };
	});
	const pages = [...readmePages, ...EXTRA_PAGES.map((page) => ({ ...page, summary: summaryOf(page.markdown), headings: [] }))];
	const grouped = new Set([...API_ORDER, ...REFERENCE_ORDER]);
	const guide = readmePages.filter((page) => !grouped.has(page.slug)).map((page) => page.slug);

	return {
		pages,
		nav: [
			{ title: 'Guide', slugs: guide },
			{ title: 'API', slugs: API_ORDER },
			{ title: 'Reference', slugs: REFERENCE_ORDER },
			{ title: 'Examples', slugs: ['examples'] },
		],
	};
}
