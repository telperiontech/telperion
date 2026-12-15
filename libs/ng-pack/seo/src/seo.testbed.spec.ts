import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, type Routes } from '@angular/router';

import { provideSeo } from './provide-seo';
import { Seo } from './seo';
import type { SeoOptions } from './seo.types';

@Component({ template: '' })
class Page {}

const routes: Routes = [
  { path: '', component: Page, data: Seo.data({ title: 'Acme — tools for makers', titleTemplate: false }) },
  { path: 'pricing', component: Page, data: Seo.data({ title: 'Pricing', description: 'Plans and prices' }) },
  {
    path: 'blog',
    data: Seo.data({ type: 'article', image: { url: '/blog.png', alt: 'The blog' }, robots: 'noindex' }),
    children: [
      { path: '', component: Page, data: Seo.data({ title: 'Blog' }) },
      { path: 'hello', component: Page, data: Seo.data({ title: 'Hello', robots: 'index, follow' }) },
    ],
  },
  { path: 'moved', component: Page, data: Seo.data({ title: 'Moved', canonical: '/pricing?ref=moved' }) },
  { path: 'untitled', component: Page },
];
const options: SeoOptions = {
  origin: 'https://example.com/',
  siteName: 'Acme',
  titleTemplate: '%s · Acme',
  defaults: { description: 'Acme makes things', locale: 'en_US' },
};

function setup(seoOptions: SeoOptions = options) {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), provideSeo(seoOptions)] });
  TestBed.inject(Seo);

  return TestBed.inject(Router);
}

async function navigate(router: Router, url: string) {
  await router.navigateByUrl(url);
  TestBed.tick();
}

function meta(key: string): string | null | undefined {
  return document.head.querySelector(`meta[name="${key}"], meta[property="${key}"]`)?.getAttribute('content');
}

function canonicalLinks(): string[] {
  return Array.from(document.head.querySelectorAll('link[rel="canonical"]'), link => link.getAttribute('href') ?? '');
}

describe('Seo', () => {
  afterEach(() => {
    document.head.querySelectorAll('meta, link[rel="canonical"]').forEach(element => element.remove());
    document.title = '';
  });

  it('writes title, description, Open Graph and Twitter tags of the route', async () => {
    await navigate(setup(), '/pricing');

    expect(document.title).toBe('Pricing · Acme');
    expect(meta('description')).toBe('Plans and prices');
    expect(meta('og:type')).toBe('website');
    expect(meta('og:site_name')).toBe('Acme');
    expect(meta('og:locale')).toBe('en_US');
    expect(meta('og:title')).toBe('Pricing');
    expect(meta('og:description')).toBe('Plans and prices');
    expect(meta('twitter:card')).toBe('summary');
    expect(meta('twitter:title')).toBe('Pricing');
    expect(meta('twitter:description')).toBe('Plans and prices');
  });

  it('uses the title as is when the page opts out of the template', async () => {
    await navigate(setup(), '/');

    expect(document.title).toBe('Acme — tools for makers');
  });

  it('applies a function template', async () => {
    await navigate(setup({ ...options, titleTemplate: title => `${title.toUpperCase()} | Acme` }), '/pricing');

    expect(document.title).toBe('PRICING | Acme');
  });

  it('falls back to the site name and the default description', async () => {
    await navigate(setup(), '/untitled');

    expect(document.title).toBe('Acme');
    expect(meta('og:title')).toBe('Acme');
    expect(meta('description')).toBe('Acme makes things');
  });

  it('merges defaults, parent routes and the deepest route', async () => {
    const router = setup();

    await navigate(router, '/blog/hello');

    expect(document.title).toBe('Hello · Acme');
    expect(meta('description')).toBe('Acme makes things');
    expect(meta('og:type')).toBe('article');
    expect(meta('og:image')).toBe('https://example.com/blog.png');
    expect(meta('og:image:alt')).toBe('The blog');
    expect(meta('twitter:card')).toBe('summary_large_image');
    expect(meta('twitter:image')).toBe('https://example.com/blog.png');
    expect(meta('robots')).toBe('index, follow');

    await navigate(router, '/blog');

    expect(meta('robots')).toBe('noindex');
  });

  it('builds canonical and og:url from the origin and the path, without query and fragment', async () => {
    const router = setup();

    await navigate(router, '/pricing?plan=pro#faq');

    expect(canonicalLinks()).toEqual(['https://example.com/pricing']);
    expect(meta('og:url')).toBe('https://example.com/pricing');

    await navigate(router, '/moved');

    expect(canonicalLinks()).toEqual(['https://example.com/pricing']);
  });

  it('removes the tags the next page does not set', async () => {
    const router = setup();

    await navigate(router, '/blog/hello');
    expect(meta('og:image')).toBe('https://example.com/blog.png');

    await navigate(router, '/pricing');

    expect(meta('og:image')).toBeUndefined();
    expect(meta('og:image:alt')).toBeUndefined();
    expect(meta('twitter:image')).toBeUndefined();
    expect(meta('robots')).toBeUndefined();
    expect(meta('og:type')).toBe('website');
    expect(meta('twitter:card')).toBe('summary');
    expect(document.head.querySelectorAll('meta[property="og:type"]')).toHaveLength(1);
  });

  it('keeps exactly one canonical link, reusing the prerendered one', async () => {
    document.head.insertAdjacentHTML(
      'beforeend',
      '<link rel="canonical" href="https://example.com/pricing"><link rel="canonical" href="https://example.com/pricing">',
    );

    const router = setup();

    await navigate(router, '/pricing');
    await navigate(router, '/blog');
    await navigate(router, '/');

    expect(canonicalLinks()).toEqual(['https://example.com/']);
  });

  it('exposes the active page', async () => {
    const router = setup();

    expect(TestBed.inject(Seo).page()).toBeUndefined();

    await navigate(router, '/blog?x=1');

    expect(TestBed.inject(Seo).page()).toEqual({
      description: 'Acme makes things',
      locale: 'en_US',
      type: 'article',
      image: { url: '/blog.png', alt: 'The blog' },
      robots: 'noindex',
      title: 'Blog',
      path: '/blog',
      url: 'https://example.com/blog',
    });
  });
});
