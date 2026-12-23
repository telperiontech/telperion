import { onNavigate } from '@osw/core';
// Relative: `@osw/docs` also exports React components, which the shell doesn't load
import { SITE_DESCRIPTION, SITE_TITLE } from '../../kit/docs/src/meta/page-title';

/** The `<head>` element matching `selector`, created from `create` when missing */
function headElement<T extends HTMLElement>(selector: string, create: () => T): T {
	return document.head.querySelector<T>(selector) ?? document.head.appendChild(create());
}

/**
 * Keeps the page-specific `<head>` tags right on every navigation. The served HTML already has the
 * first page's title and description (`scripts/page-heads`), so only later pages reset them.
 *
 * - `<link rel="canonical">`: the current path on this origin, without query or hash
 * - `<title>` and `<meta name="description">`: reset to the site's when the path changes, for remotes to
 *   override (`usePageMeta` of `@osw/docs`). This runs synchronously on navigation, before the remotes
 *   re-render; `docsRemote` resets the title once more when a remote leaves.
 *
 * The link preview tags (`og:*`, `twitter:*`) stay the first page's: only crawlers read them, from the HTML.
 */
export function trackPageHead(): () => void {
	const canonical = headElement('link[rel="canonical"]', () =>
		Object.assign(document.createElement('link'), { rel: 'canonical' })
	);
	const description = headElement('meta[name="description"]', () =>
		Object.assign(document.createElement('meta'), { name: 'description', content: SITE_DESCRIPTION })
	);
	let lastPath = window.location.pathname;
	const updateCanonical = () => {
		canonical.href = new URL(window.location.pathname, window.location.origin).href;
	};

	updateCanonical();

	return onNavigate(() => {
		// Anchor and query changes stay on the same page, whose remote won't set its title again
		if (window.location.pathname === lastPath) return;

		lastPath = window.location.pathname;
		updateCanonical();
		document.title = SITE_TITLE;
		description.content = SITE_DESCRIPTION;
	});
}
