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
 * The options can also come from a function, called once in an injection context when the service
 * starts, so it may `inject()` services; e.g. an origin from the runtime config:
 *
 * ```ts
 * provideSeo(() => {
 *   const config = inject(AppConfig);
 *
 *   return { origin: computed(() => config.value()?.siteUrl ?? ''), siteName: 'Acme' };
 * })
 * ```
 *
 * @param options The site's origin, name, title template and default metadata, or a function that returns them
 */
export function provideSeo(options: SeoOptions | (() => SeoOptions)): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: SEO_OPTIONS, useFactory: seoOptionsFactory(options) },
    provideEnvironmentInitializer(() => void inject(Seo)),
  ]);
}

/** Both forms of the options as one factory: a function as is, an object as a function that returns it */
function seoOptionsFactory(options: SeoOptions | (() => SeoOptions)): () => SeoOptions {
  return typeof options === 'function' ? options : () => options;
}
