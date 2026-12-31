import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, type Routes } from '@angular/router';

import { provideSeo } from './provide-seo';
import { Seo } from './seo';

@Component({ template: '' })
class Page {}

const routes: Routes = [
  {
    path: 'en',
    component: Page,
    data: Seo.data({
      title: 'Home',
      locale: 'en_US',
      alternateLocales: ['tr_TR'],
      alternates: { en: '/en', tr: 'https://example.com.tr/', 'x-default': '/en' },
      image: { url: '/og.png', width: 1200, height: 630 },
    }),
  },
  { path: 'terms', component: Page, data: Seo.data({ title: 'Terms', image: { url: '/og.png' } }) },
];
const alternates = () =>
  Array.from(document.head.querySelectorAll('link[rel="alternate"][hreflang]'), link => [link.getAttribute('hreflang'), link.getAttribute('href')]);
const contents = (property: string) =>
  Array.from(document.head.querySelectorAll(`meta[property="${property}"]`), meta => meta.getAttribute('content'));

describe('Seo languages and image size', () => {
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideSeo({ origin: 'https://example.com' })] });
    router = TestBed.inject(Router);
    TestBed.inject(Seo);
  });
  afterEach(() => document.head.querySelectorAll('meta, link').forEach(element => element.remove()));

  const navigate = async (url: string) => {
    await router.navigateByUrl(url);
    TestBed.tick();
  };

  it('writes the translations and the image size of a page, and removes them on the next', async () => {
    await navigate('/en');

    expect(alternates()).toEqual([
      ['en', 'https://example.com/en'],
      ['tr', 'https://example.com.tr/'],
      ['x-default', 'https://example.com/en'],
    ]);
    expect(contents('og:locale:alternate')).toEqual(['tr_TR']);
    expect([contents('og:image:width'), contents('og:image:height')]).toEqual([['1200'], ['630']]);

    await navigate('/terms');

    expect(alternates()).toEqual([]);
    expect([contents('og:locale:alternate'), contents('og:image:width'), contents('og:image:height')]).toEqual([[], [], []]);
  });

  it('keeps a size and translations of index.html while no page sets its own', async () => {
    document.head.insertAdjacentHTML(
      'beforeend',
      '<meta property="og:image:width" content="800"><link rel="alternate" hreflang="fr" href="/fr">',
    );

    await navigate('/terms');

    expect(contents('og:image:width')).toEqual(['800']);
    expect(alternates()).toEqual([['fr', '/fr']]);
  });
});
