import { type EnvironmentProviders, inject, makeEnvironmentProviders, provideEnvironmentInitializer } from '@angular/core';
import type { AnalyticsPage } from '@telperion/analytics';
import { memoryPage } from '@telperion/analytics/testing/memory-page';

import { ANALYTICS_OPTIONS, type AnalyticsOptions } from './analytics-options';
import { ANALYTICS_PAGE } from './analytics-page';
import { AnalyticsService } from './analytics.service';

/**
 * Starts consent-gated analytics (see {@link AnalyticsService}) with the app, before the first navigation:
 *
 * ```ts
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideRouter(routes),
 *     provideAnalytics(() => {
 *       const consent = inject(ConsentState); // the app's own
 *
 *       return {
 *         purposes: computed(() => ({ analytics: consent.answer() === 'granted' })),
 *         providers: inject(AppConfig).value$.pipe(map(config => [config.gaMeasurementId && ga4({ id: config.gaMeasurementId })])),
 *       };
 *     }),
 *   ],
 * };
 * ```
 *
 * The options can be an object, or a function called once in an injection context, so it may `inject()` the app's
 * consent state and runtime config. Needs the router.
 *
 * @param options The purposes and the providers, or a function that returns them
 */
export function provideAnalytics(options: AnalyticsOptions | (() => AnalyticsOptions)): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: ANALYTICS_OPTIONS, useFactory: typeof options === 'function' ? options : () => options },
    AnalyticsService,
    provideEnvironmentInitializer(() => void inject(AnalyticsService)),
  ]);
}

/**
 * Runs analytics in tests against an in-memory page: nothing touches the document, and the page records the
 * scripts and cookies a provider would have used. Combine with `recordingProvider()` of
 * `@telperion/analytics/testing` to see what the app sends.
 *
 * ```ts
 * const provider = recordingProvider();
 *
 * TestBed.configureTestingModule({
 *   providers: [provideRouter(routes), provideAnalytics({ purposes: of({ analytics: true }), providers: [provider] }), provideAnalyticsTesting()],
 * });
 * ```
 *
 * @param page The page; a new `memoryPage()` by default
 */
export function provideAnalyticsTesting(page: AnalyticsPage = memoryPage()): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: ANALYTICS_PAGE, useValue: page }]);
}
