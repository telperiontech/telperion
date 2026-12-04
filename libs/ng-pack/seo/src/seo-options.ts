import { InjectionToken } from '@angular/core';

import type { SeoOptions } from './seo.types';

/**
 * The options given to `provideSeo()`, read by the `Seo` service
 */
export const SEO_OPTIONS = new InjectionToken<SeoOptions>('SEO_OPTIONS');
