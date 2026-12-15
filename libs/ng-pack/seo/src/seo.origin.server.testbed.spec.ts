// @vitest-environment node
// Like a real server: no browser DOM, so the server platform renders with its own (Domino)

import { Component, computed, inject, InjectionToken } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { provideRouter, RouterOutlet } from '@angular/router';

import { provideSeo } from './provide-seo';
import { Seo } from './seo';

@Component({ selector: 'tng-root', imports: [RouterOutlet], template: '<router-outlet />' })
class App {}

@Component({ template: '<h1>Pricing</h1>' })
class PricingPage {}

/** Stands in for a runtime config the server is given directly, so it is there when Seo starts */
const SITE_URL = new InjectionToken<string>('SITE_URL');
const document = `<!doctype html><html><head><title>App</title></head><body><tng-root></tng-root></body></html>`;

function bootstrap(context: BootstrapContext) {
  return bootstrapApplication(
    App,
    {
      providers: [
        provideServerRendering(),
        { provide: SITE_URL, useValue: 'https://example.com' },
        provideRouter([
          { path: 'pricing', component: PricingPage, data: Seo.data({ title: 'Pricing', jsonLd: page => ({ '@type': 'WebPage', url: page.url }) }) },
        ]),
        provideSeo(() => {
          const siteUrl = inject(SITE_URL);

          return { origin: computed(() => siteUrl) };
        }),
      ],
    },
    context,
  );
}

describe('Seo origin on the server', () => {
  it('renders absolute URLs from a signal origin that is known at the start', async () => {
    const html = await renderApplication(bootstrap, { document, url: '/pricing' });

    expect(html).toContain('<link rel="canonical" href="https://example.com/pricing">');
    expect(html).toContain('<meta property="og:url" content="https://example.com/pricing">');
    expect(html).toContain('"url":"https://example.com/pricing"');
  });
});
