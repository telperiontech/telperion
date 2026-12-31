import { describe, expect, it } from 'vitest';

import { headHtml } from './head-html';
import { headTags } from './head-tags';
import { headUrl } from './head-url';
import type { PageHead } from './page-head';

const page: PageHead = {
  origin: 'https://example.com/',
  path: '/en?ref=mail#top',
  siteName: 'Acme',
  title: 'Tools & more · Acme',
  shareTitle: 'Tools & more',
  description: 'Say "hi"',
  locale: 'en_US',
  alternateLocales: ['tr_TR'],
  alternates: { en: '/en', tr: '/', 'x-default': '/' },
  image: { url: '/og.png?v=2', alt: 'A workbench', width: 1200, height: 630 },
  robots: 'noindex',
};

// Runs in Node, without a document
describe('headTags', () => {
  it('makes every tag of a page', () => {
    expect(typeof document).toBe('undefined');
    expect(headHtml(headTags(page)).split('\n')).toEqual([
      '<title>Tools &amp; more · Acme</title>',
      '<meta name="description" content="Say &quot;hi&quot;">',
      '<meta name="robots" content="noindex">',
      '<link rel="canonical" href="https://example.com/en">',
      '<link rel="alternate" hreflang="en" href="https://example.com/en" data-telperion-seo="">',
      '<link rel="alternate" hreflang="tr" href="https://example.com/" data-telperion-seo="">',
      '<link rel="alternate" hreflang="x-default" href="https://example.com/" data-telperion-seo="">',
      '<meta property="og:type" content="website">',
      '<meta property="og:site_name" content="Acme">',
      '<meta property="og:locale" content="en_US">',
      '<meta property="og:locale:alternate" content="tr_TR" data-telperion-seo="">',
      '<meta property="og:title" content="Tools &amp; more">',
      '<meta property="og:description" content="Say &quot;hi&quot;">',
      '<meta property="og:url" content="https://example.com/en">',
      '<meta property="og:image" content="https://example.com/og.png?v=2">',
      '<meta property="og:image:width" content="1200" data-telperion-seo="">',
      '<meta property="og:image:height" content="630" data-telperion-seo="">',
      '<meta property="og:image:alt" content="A workbench">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<meta name="twitter:title" content="Tools &amp; more">',
      '<meta name="twitter:description" content="Say &quot;hi&quot;">',
      '<meta name="twitter:image" content="https://example.com/og.png?v=2">',
      '<meta name="twitter:image:alt" content="A workbench">',
    ]);
  });

  it('makes no tag for what is not given', () => {
    expect(headHtml(headTags({ title: 'Acme' })).split('\n')).toEqual([
      '<title>Acme</title>',
      '<meta property="og:type" content="website">',
      '<meta property="og:title" content="Acme">',
      '<meta name="twitter:card" content="summary">',
      '<meta name="twitter:title" content="Acme">',
    ]);
  });

  it('joins structured data into one graph that cannot end its script', () => {
    const [script] = headTags({ jsonLd: { '@type': 'Thing', name: '</script><!-- & \u2028' } }).filter(({ tag }) => tag === 'script');

    expect(script.text).not.toMatch(/[<>&\u2028]/);
    expect(JSON.parse(script.text ?? '')).toEqual({
      '@context': 'https://schema.org',
      '@graph': [{ '@type': 'Thing', name: '</script><!-- & \u2028' }],
    });
    expect(headHtml([script])).toBe(`<script type="application/ld+json" data-telperion-seo="">${script.text}</script>`);
    expect(headTags({ jsonLd: [] }).some(({ tag }) => tag === 'script')).toBe(false);
  });
});

describe('headUrl', () => {
  it('resolves paths against the origin and keeps absolute URLs', () => {
    expect(headUrl('https://example.com/app/', 'pricing')).toBe('https://example.com/app/pricing');
    expect(headUrl('https://example.com', 'https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
    expect(headUrl('', '/pricing')).toBe('/pricing');
  });
});
