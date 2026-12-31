import type { HeadTag } from '@telperion/dom-utils/head/head-tag';

import { HEAD_MARK } from './head-mark';

/** One kind of tag in a document: the elements a tag of it takes over, and those that go when there is no tag for them */
interface HeadSlot {
  readonly tag: HeadTag['tag'];
  /** The attributes that make a tag one of this kind */
  readonly attrs: Readonly<Record<string, string>>;
  readonly takesOver: string;
  readonly removes?: string;
}

const MARKED = `[${HEAD_MARK}]`;
/** A `<meta>` whose tags are all ours: one the page does not set goes, whoever wrote it */
const owned = (attr: 'name' | 'property', key: string): HeadSlot => {
  const selector = `meta[${attr}="${key}"]`;

  return { tag: 'meta', attrs: { [attr]: key }, takesOver: selector, removes: selector };
};
/** A `<meta>` the app may have in its HTML as well: only one we wrote goes */
const shared = (key: string): HeadSlot => {
  const selector = `meta[property="${key}"]`;

  return { tag: 'meta', attrs: { property: key }, takesOver: selector, removes: `${selector}${MARKED}` };
};
const JSON_LD = `script[type="application/ld+json"]${MARKED}`;
const ALTERNATES = 'link[rel="alternate"][hreflang]';
const SLOTS: readonly HeadSlot[] = [
  { tag: 'title', attrs: {}, takesOver: 'title' },
  { tag: 'link', attrs: { rel: 'canonical' }, takesOver: 'link[rel="canonical"]', removes: 'link[rel="canonical"]' },
  { tag: 'link', attrs: { rel: 'alternate' }, takesOver: ALTERNATES, removes: `${ALTERNATES}${MARKED}` },
  { tag: 'script', attrs: { type: 'application/ld+json' }, takesOver: JSON_LD, removes: JSON_LD },
  ...['description', 'robots', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt'].map(
    key => owned('name', key),
  ),
  ...['type', 'site_name', 'locale', 'title', 'description', 'url', 'image', 'image:alt'].map(key => owned('property', `og:${key}`)),
  ...['og:locale:alternate', 'og:image:width', 'og:image:height'].map(shared),
];
const holds = (slot: HeadSlot, { tag, attrs }: HeadTag): boolean =>
  tag === slot.tag && Object.entries(slot.attrs).every(([name, value]) => attrs[name] === value);

/**
 * Brings a document's `<head>` in step with the tags of {@link headTags}: elements that are there (from the page's
 * HTML or the call before) are updated, missing ones added, and those the page has no tag for removed, so nothing of
 * the page before stays after a client-side navigation. Works on a server's document too.
 *
 * ```ts
 * import { headTags, writeHead } from '@telperion/dom-utils/head';
 *
 * writeHead(document, headTags({ origin: 'https://example.com', path: '/pricing', title: 'Pricing' }));
 * ```
 *
 * - The title stays as it is without a `title`.
 * - Structured data, translations (`hreflang`, `og:locale:alternate`) and image sizes are only removed when this
 *   function wrote them, which their `data-telperion-seo` attribute tells. Other JSON-LD scripts are never touched;
 *   translations and sizes of the app's own HTML are taken over once a page sets its own.
 * - Only the kinds of tags that `headTags` makes are written. Add others, such as icons, yourself.
 *
 * @param document The document to write to
 * @param tags All tags of the page, as `headTags` gives them
 */
export function writeHead(document: Document, tags: readonly HeadTag[]): void {
  SLOTS.map(slot => ({ slot, wanted: tags.filter(tag => holds(slot, tag)) })).forEach(({ slot, wanted }) => {
    const selector = wanted.length ? slot.takesOver : slot.removes;
    const found: Element[] = selector ? Array.from(document.head.querySelectorAll(selector)) : [];

    found.slice(wanted.length).forEach(element => element.remove());
    wanted.forEach(({ tag, attrs, text }, index) => {
      const element = found[index] ?? document.head.appendChild(document.createElement(tag));

      Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, value));

      if (text !== undefined) element.textContent = text;
    });
  });
}
