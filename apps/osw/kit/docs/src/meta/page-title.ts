/** Name of the site: the title of `/` and the end of every library's overview title */
export const SITE_TITLE = 'Telperion Open Source';

/** Description of the site, for `/` and for pages without their own */
export const SITE_DESCRIPTION =
	'Open-source TypeScript utilities, web components, Angular and React building blocks, and developer infrastructure by Telperion.';

/**
 * Document title of a page, from the most specific part to the least: `Fetching · ng-pack`.
 * React-free: the pages set it in the browser, and the shell's build writes it into the served HTML.
 */
export const pageTitle = (...parts: string[]): string => parts.join(' · ');

/** Title of a library's overview page: `ng-pack · Telperion Open Source` */
export const overviewTitle = (library: string): string => pageTitle(library, SITE_TITLE);
