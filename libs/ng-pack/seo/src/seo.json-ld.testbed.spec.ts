import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, type Routes } from '@angular/router';

import { provideSeo } from './provide-seo';
import { Seo } from './seo';
import type { SeoOptions } from './seo.types';

@Component({ template: '' })
class Page {}

const organization = { '@type': 'Organization', '@id': 'https://example.com/#org', name: 'Acme' };
const website = { '@type': 'WebSite', name: 'Acme', url: 'https://example.com/' };
const routes: Routes = [
  { path: '', component: Page },
  { path: 'pricing', component: Page, data: Seo.data({ title: 'Pricing', jsonLd: { '@type': 'WebPage', name: 'Pricing' } }) },
  {
    path: 'blog',
    data: Seo.data({ jsonLd: [{ '@type': 'Blog', name: 'Acme blog' }] }),
    children: [
      { path: '', component: Page },
      {
        path: 'hello',
        component: Page,
        data: Seo.data({
          title: 'Hello',
          jsonLd: page => ({ '@type': 'BlogPosting', headline: page.title, url: page.url, path: page.path }),
        }),
      },
    ],
  },
  { path: 'moved', component: Page, data: Seo.data({ canonical: '/pricing', jsonLd: page => [{ '@type': 'WebPage', url: page.url }] }) },
  { path: 'unsafe', component: Page, data: Seo.data({ jsonLd: { '@type': 'Thing', name: '</script><script>alert(1)</script> & <!--' } }) },
];
const options: SeoOptions = { origin: 'https://example.com', siteName: 'Acme', defaults: { jsonLd: [organization, website] } };

function setup(seoOptions: SeoOptions = options) {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), provideSeo(seoOptions)] });
  TestBed.inject(Seo);

  return TestBed.inject(Router);
}

async function navigate(router: Router, url: string) {
  await router.navigateByUrl(url);
  TestBed.tick();
}

function ownedScripts(): HTMLScriptElement[] {
  return Array.from(document.head.querySelectorAll('script[type="application/ld+json"][data-telperion-seo]'));
}

function graph(): unknown[] | undefined {
  const scripts = ownedScripts();

  expect(scripts.length).toBeLessThanOrEqual(1);

  return scripts[0] && (JSON.parse(scripts[0].textContent ?? '') as { '@context': string; '@graph': unknown[] })['@graph'];
}

describe('Seo JSON-LD', () => {
  afterEach(() => {
    document.head.querySelectorAll('meta, link[rel="canonical"], script').forEach(element => element.remove());
    document.title = '';
  });

  it('writes the defaults as one schema.org graph', async () => {
    await navigate(setup(), '/');

    expect(JSON.parse(ownedScripts()[0].textContent ?? '')).toEqual({ '@context': 'https://schema.org', '@graph': [organization, website] });
  });

  it('adds the nodes of the route after the defaults', async () => {
    await navigate(setup(), '/pricing');

    expect(graph()).toEqual([organization, website, { '@type': 'WebPage', name: 'Pricing' }]);
  });

  it('joins the nodes of every route on the chain, root first', async () => {
    await navigate(setup(), '/blog/hello?ref=feed');

    expect(graph()).toEqual([
      organization,
      website,
      { '@type': 'Blog', name: 'Acme blog' },
      { '@type': 'BlogPosting', headline: 'Hello', url: 'https://example.com/blog/hello', path: '/blog/hello' },
    ]);
  });

  it('calls a function with the active page and its canonical URL', async () => {
    await navigate(setup(), '/moved');

    expect(graph()).toEqual([organization, website, { '@type': 'WebPage', url: 'https://example.com/pricing' }]);
  });

  it('removes the script when the page has no nodes', async () => {
    const router = setup({ origin: 'https://example.com' });

    await navigate(router, '/pricing');
    expect(graph()).toEqual([{ '@type': 'WebPage', name: 'Pricing' }]);

    await navigate(router, '/');

    expect(ownedScripts()).toEqual([]);
  });

  it('keeps one script over several navigations, reusing the prerendered one and leaving the app scripts alone', async () => {
    document.head.insertAdjacentHTML(
      'beforeend',
      '<script type="application/ld+json">{"@type":"Organization"}</script>' +
        '<script type="application/ld+json" data-telperion-seo>{}</script><script type="application/ld+json" data-telperion-seo>{}</script>',
    );

    const prerendered = ownedScripts()[0];
    const router = setup();

    await navigate(router, '/pricing');
    await navigate(router, '/blog/hello');
    await navigate(router, '/blog');
    await navigate(router, '/pricing');

    expect(ownedScripts()).toEqual([prerendered]);
    expect(graph()).toEqual([organization, website, { '@type': 'WebPage', name: 'Pricing' }]);
    expect(document.head.querySelectorAll('script[type="application/ld+json"]:not([data-telperion-seo])')).toHaveLength(1);
  });

  it('escapes the JSON so a value cannot end the script tag', async () => {
    await navigate(setup(), '/unsafe');

    const text = ownedScripts()[0].textContent ?? '';

    expect(text).not.toMatch(/[<>&]/);
    expect(text).toContain('\\u003c/script\\u003e');
    expect(graph()?.at(-1)).toEqual({ '@type': 'Thing', name: '</script><script>alert(1)</script> & <!--' });
  });

  it('leaves jsonLd out of the active page', async () => {
    const router = setup();

    await navigate(router, '/pricing');

    expect(TestBed.inject(Seo).page()).toEqual({ title: 'Pricing', path: '/pricing', url: 'https://example.com/pricing' });
  });
});
