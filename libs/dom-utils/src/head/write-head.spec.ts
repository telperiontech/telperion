// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import { headHtml } from './head-html';
import { headTags } from './head-tags';
import type { PageHead } from './page-head';
import { writeHead } from './write-head';

const page: PageHead = {
  origin: 'https://example.com',
  path: '/en',
  title: 'Acme',
  description: 'Tools',
  alternateLocales: ['tr_TR', 'de_DE'],
  alternates: { en: '/en', tr: '/' },
  image: { url: '/og.png', alt: 'A workbench', width: 1200, height: 630 },
  robots: 'noindex',
  jsonLd: [{ '@type': 'WebSite', name: 'Acme' }],
};
const write = (head: PageHead) => writeHead(document, headTags(head));
/** The head's elements in one order, as a slot writes its own together */
const lines = (html: string) => html.replace(/></g, '>\n<').split('\n').filter(Boolean).sort();

describe('writeHead', () => {
  beforeEach(() => void (document.head.innerHTML = ''));

  it('writes what headHtml writes, once however often it runs', () => {
    write(page);
    write(page);

    expect(lines(document.head.innerHTML)).toEqual(lines(headHtml(headTags(page))));
  });

  it('takes over the elements that are there', () => {
    document.head.innerHTML = headHtml(headTags({ ...page, title: 'Before', path: '/before', robots: 'none' }));

    const before = Array.from(document.head.children);

    write(page);

    expect(Array.from(document.head.children)).toEqual(before);
    expect(document.title).toBe('Acme');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://example.com/en');
  });

  it('leaves nothing of the page before, and the title without a new one', () => {
    write(page);
    write({});

    expect(lines(document.head.innerHTML)).toEqual(
      lines('<title>Acme</title><meta property="og:type" content="website"><meta name="twitter:card" content="summary">'),
    );
  });

  it('drops duplicates of a tag', () => {
    document.head.innerHTML = '<link rel="canonical" href="/a"><link rel="canonical" href="/b"><meta name="description" content="a"><meta name="description" content="b">';

    write(page);

    expect(document.querySelectorAll('link[rel="canonical"], meta[name="description"]')).toHaveLength(2);
  });

  it("removes the app's own sizes and translations only for new ones, and never its scripts and other links", () => {
    const own = [
      '<meta property="og:image:width" content="800">',
      '<link rel="alternate" hreflang="fr" href="/fr">',
      '<link rel="alternate" type="application/rss+xml" href="/rss.xml">',
      '<script type="application/ld+json">{"own":true}</script>',
    ];
    document.head.innerHTML = own.join('');

    write({ title: 'Acme' });
    expect(own.filter(html => !document.head.innerHTML.includes(html))).toEqual([]);

    write(page);
    write({ title: 'Acme' });
    expect(own.filter(html => !document.head.innerHTML.includes(html))).toEqual(own.slice(0, 2));
  });
});
