import type { HeadTag } from '@telperion/dom-utils/head/head-tag';
import { headUrl } from '@telperion/dom-utils/head/head-url';
import type { PageHead } from '@telperion/dom-utils/head/page-head';

import { HEAD_MARK } from './head-mark';
import { jsonLdText } from './json-ld';

type Attrs = Readonly<Record<string, string>>;

const MARK: Attrs = { [HEAD_MARK]: '' };
/** A `<meta>` tag as a list: of one, or of none without content */
const meta = (attr: 'name' | 'property', key: string, content: string | undefined, mark?: Attrs): HeadTag[] =>
  content === undefined ? [] : [{ tag: 'meta', attrs: { [attr]: key, content, ...mark } }];
const link = (attrs: Attrs): HeadTag => ({ tag: 'link', attrs });

/**
 * The tags of a page's `<head>` from one definition: title, description, `robots`, the canonical URL, the page's
 * translations (`hreflang`), Open Graph, Twitter card and schema.org structured data.
 *
 * The tags are plain data, made without a document, so they work in a build script or on a server as well as in a
 * browser: `headHtml` writes them as HTML, `writeHead` into a document, and a template language can loop over them.
 *
 * ```ts
 * import { headHtml, headTags } from '@telperion/dom-utils/head';
 *
 * const tags = headTags({
 *   origin: 'https://example.com',
 *   path: '/en',
 *   siteName: 'Acme',
 *   title: 'Acme: tools for makers',
 *   description: 'Everything a workshop needs.',
 *   locale: 'en_US',
 *   alternates: { en: '/en', tr: '/', 'x-default': '/' },
 *   image: { url: '/og.png', alt: 'A workbench', width: 1200, height: 630 },
 * });
 *
 * headHtml(tags); // '<title>Acme: tools for makers</title>\n<meta name="description" …'
 * ```
 *
 * @param page What the page says about itself; only what is given gets a tag
 */
export function headTags(page: PageHead): HeadTag[] {
  const { title, shareTitle = title, description, origin = '', path, image, type = 'website' } = page;
  const url = path === undefined ? undefined : headUrl(origin, path).split(/[?#]/)[0];
  const picture = image && headUrl(origin, image.url);
  const jsonLd = jsonLdText(page.jsonLd);

  return [
    ...(title === undefined ? [] : [{ tag: 'title', attrs: {}, text: title } as const]),
    ...meta('name', 'description', description),
    ...meta('name', 'robots', page.robots),
    ...(url === undefined ? [] : [link({ rel: 'canonical', href: url })]),
    ...Object.entries(page.alternates ?? {}).map(([hreflang, alternate]) =>
      link({ rel: 'alternate', hreflang, href: headUrl(origin, alternate), ...MARK }),
    ),
    ...meta('property', 'og:type', type),
    ...meta('property', 'og:site_name', page.siteName),
    ...meta('property', 'og:locale', page.locale),
    ...(page.alternateLocales ?? []).flatMap(locale => meta('property', 'og:locale:alternate', locale, MARK)),
    ...meta('property', 'og:title', shareTitle),
    ...meta('property', 'og:description', description),
    ...meta('property', 'og:url', url),
    ...meta('property', 'og:image', picture),
    ...meta('property', 'og:image:width', image?.width?.toString(), MARK),
    ...meta('property', 'og:image:height', image?.height?.toString(), MARK),
    ...meta('property', 'og:image:alt', image?.alt),
    ...meta('name', 'twitter:card', page.twitterCard ?? (image ? 'summary_large_image' : 'summary')),
    ...meta('name', 'twitter:title', shareTitle),
    ...meta('name', 'twitter:description', description),
    ...meta('name', 'twitter:image', picture),
    ...meta('name', 'twitter:image:alt', image?.alt),
    ...(jsonLd === undefined ? [] : [{ tag: 'script', attrs: { type: 'application/ld+json', ...MARK }, text: jsonLd } as const]),
  ];
}
