import { Component, computed, inject, Injectable, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, type Routes } from '@angular/router';

import { provideSeo } from './provide-seo';
import { Seo } from './seo';
import type { SeoOptions } from './seo.types';

@Component({ template: '' })
class Page {}

/** Stands in for a runtime config that loads after the app has started */
@Injectable({ providedIn: 'root' })
class SiteConfig {
  readonly value = signal<{ siteUrl: string } | undefined>(undefined);
}

const routes: Routes = [
  {
    path: 'pricing',
    component: Page,
    data: Seo.data({
      title: 'Pricing',
      image: { url: '/pricing.png' },
      jsonLd: page => ({ '@type': 'WebPage', '@id': `${page.url}#page`, url: page.url }),
    }),
  },
];

function setup(options: SeoOptions | (() => SeoOptions)) {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), provideSeo(options)] });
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

function canonical(): string | null | undefined {
  return document.head.querySelector('link[rel="canonical"]')?.getAttribute('href');
}

function graph(): unknown[] | undefined {
  const script = document.head.querySelector('script[type="application/ld+json"][data-telperion-seo]');

  return script ? (JSON.parse(script.textContent ?? '') as { '@graph': unknown[] })['@graph'] : undefined;
}

function expectHeadAt(origin: string) {
  expect(canonical()).toBe(`${origin}/pricing`);
  expect(meta('og:url')).toBe(`${origin}/pricing`);
  expect(meta('og:image')).toBe(`${origin}/pricing.png`);
  expect(meta('twitter:image')).toBe(`${origin}/pricing.png`);
  expect(graph()).toEqual([{ '@type': 'WebPage', '@id': `${origin}/pricing#page`, url: `${origin}/pricing` }]);
}

describe('Seo origin', () => {
  afterEach(() => {
    document.head.querySelectorAll('meta, link[rel="canonical"], script').forEach(element => element.remove());
    document.title = '';
  });

  it('keeps the plain string form as it was', async () => {
    await navigate(setup({ origin: 'https://example.com/' }), '/pricing?plan=pro');

    expectHeadAt('https://example.com');
    expect(TestBed.inject(Seo).page()?.url).toBe('https://example.com/pricing');
  });

  it('writes the head again when a signal origin changes after the start', async () => {
    const origin = signal('https://first.example.com');

    await navigate(setup({ origin }), '/pricing');
    expectHeadAt('https://first.example.com');

    origin.set('https://second.example.com');
    TestBed.tick();

    expectHeadAt('https://second.example.com');
    expect(TestBed.inject(Seo).page()?.url).toBe('https://second.example.com/pricing');
  });

  it('writes root-relative URLs while the origin is empty, absolute ones once it fills in', async () => {
    const origin = signal('');

    await navigate(setup({ origin }), '/pricing');
    expectHeadAt('');

    origin.set('https://example.com');
    TestBed.tick();

    expectHeadAt('https://example.com');
  });

  it('calls an options function in an injection context, so it can inject a config that loads later', async () => {
    const router = setup(() => {
      const config = inject(SiteConfig);

      return { origin: computed(() => config.value()?.siteUrl ?? ''), siteName: 'Acme' };
    });

    await navigate(router, '/pricing');
    expect(canonical()).toBe('/pricing');
    expect(meta('og:site_name')).toBe('Acme');

    TestBed.inject(SiteConfig).value.set({ siteUrl: 'https://example.com' });
    TestBed.tick();

    expectHeadAt('https://example.com');
  });
});
