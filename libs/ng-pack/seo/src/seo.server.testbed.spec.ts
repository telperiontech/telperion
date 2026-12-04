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

const document = `<!doctype html><html><head><title>App</title><link rel="canonical" href="https://example.com/"></head><body><tng-root></tng-root></body></html>`;

function bootstrap(context: BootstrapContext) {
  return bootstrapApplication(
    App,
    {
      providers: [
        provideServerRendering(),
        provideRouter([{ path: 'pricing', component: PricingPage, data: Seo.data({ title: 'Pricing', robots: 'noindex' }) }]),
        provideSeo({ origin: 'https://example.com', siteName: 'Acme', titleTemplate: '%s · Acme' }),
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
});
