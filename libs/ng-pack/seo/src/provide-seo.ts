import { type EnvironmentProviders, inject, makeEnvironmentProviders, provideEnvironmentInitializer } from '@angular/core';

import { Seo } from './seo';
import { SEO_OPTIONS } from './seo-options';
import type { SeoOptions } from './seo.types';

/**
 * Keeps the document head in step with the active route (see {@link Seo}), from the app's start:
 *
 * ```ts
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideRouter(routes),
 *     provideSeo({
 *       origin: 'https://example.com',
 *       siteName: 'Acme',
 *       titleTemplate: '%s · Acme',
 *       defaults: { description: 'Acme makes things.', locale: 'en_US', image: { url: '/og.png', alt: 'Acme' } },
 *     }),
 *   ],
 * };
 * ```
 *
 * @param options The site's origin, name, title template and default metadata
 */
export function provideSeo(options: SeoOptions): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: SEO_OPTIONS, useValue: options },
    provideEnvironmentInitializer(() => void inject(Seo)),
  ]);
}
