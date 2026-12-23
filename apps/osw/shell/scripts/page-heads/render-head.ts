import { escapeHtml } from '@telperion/js-utils/string/escape-html';
import { SITE_TITLE } from '../../../kit/docs/src/meta/page-title';

export interface PageHead {
	title: string;
	description: string;
}

/** The title of `src/index.html`, which each page's head replaces */
const TEMPLATE_TITLE = `<title>${SITE_TITLE}</title>`;
const meta = (key: 'name' | 'property', name: string, content: string): string =>
	`<meta ${key}="${name}" content="${escapeHtml(content)}" />`;
/**
 * Title, description and link preview tags of a page. There is no `og:url` or canonical link: the same
 * file also serves paths below it that have no file of their own, and crawlers then use the URL they fetched.
 */
const headTags = ({ title, description }: PageHead): string =>
	[
		`<title>${escapeHtml(title)}</title>`,
		meta('name', 'description', description),
		meta('property', 'og:type', 'website'),
		meta('property', 'og:site_name', SITE_TITLE),
		meta('property', 'og:title', title),
		meta('property', 'og:description', description),
		meta('name', 'twitter:card', 'summary'),
		meta('name', 'twitter:title', title),
		meta('name', 'twitter:description', description),
	].join('\n  ');

/** The shell's built `index.html` with the head of one page */
export function renderHead(template: string, head: PageHead): string {
	if (!template.includes(TEMPLATE_TITLE)) throw new Error(`index.html has no ${TEMPLATE_TITLE}`);

	// A function: `$` in a description is not a replacement pattern
	return template.replace(TEMPLATE_TITLE, () => headTags(head));
}
