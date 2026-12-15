// @vitest-environment node
// Like a real server: no browser DOM, so the server platform renders with its own (Domino)

import { Component } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { provideRouter, RouterOutlet } from '@angular/router';

import { provideSeo } from './provide-seo';
import { Seo } from './seo';

@Component({ selector: 'tng-root', imports: [RouterOutlet], template: '<router-outlet />' })
class App {}

@Component({ template: '<h1>Pricing</h1>' })
class PricingPage {}

const document = `<!doctype html><html><head><title>App</title><link rel="canonical" href="https://example.com/"><script type="application/ld+json">{"@type":"Organization","name":"Acme"}</script></head><body><tng-root></tng-root></body></html>`;

function bootstrap(context: BootstrapContext) {
  return bootstrapApplication(
    App,
    {
      providers: [
        provideServerRendering(),
        provideRouter([
          {
            path: 'pricing',
            component: PricingPage,
            data: Seo.data({ title: 'Pricing', robots: 'noindex', jsonLd: page => ({ '@type': 'WebPage', name: '</script>', url: page.url }) }),
          },
        ]),
        provideSeo({
          origin: 'https://example.com',
          siteName: 'Acme',
          titleTemplate: '%s · Acme',
          defaults: { jsonLd: { '@type': 'WebSite', name: 'Acme' } },
        }),
      ],
    },
    context,
  );
}

describe('Seo on the server', () => {
  it('renders the head of the route into the HTML', async () => {
    const html = await renderApplication(bootstrap, { document, url: '/pricing?plan=pro#faq' });

    expect(html).toContain('<title>Pricing · Acme</title>');
    expect(html).toContain('<meta property="og:title" content="Pricing">');
    expect(html).toContain('<meta property="og:url" content="https://example.com/pricing">');
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html.match(/<link rel="canonical"[^>]*>/g)).toEqual(['<link rel="canonical" href="https://example.com/pricing">']);
    expect(html).toContain('<h1>Pricing</h1>');
  });

  it('renders the JSON-LD script into the HTML, next to the one the app ships', async () => {
    const html = await renderApplication(bootstrap, { document, url: '/pricing' });

    expect(html).toContain('<script type="application/ld+json">{"@type":"Organization","name":"Acme"}</script>');
    expect(html.match(/<script type="application\/ld\+json" data-telperion-seo="">[^<]*<\/script>/g)).toEqual([
      '<script type="application/ld+json" data-telperion-seo="">' +
        '{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"Acme"},' +
        '{"@type":"WebPage","name":"\\u003c/script\\u003e","url":"https://example.com/pricing"}]}</script>',
    ]);
  });
});
