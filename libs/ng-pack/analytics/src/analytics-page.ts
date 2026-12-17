import { DOCUMENT, isPlatformServer } from '@angular/common';
import { inject, InjectionToken, PLATFORM_ID } from '@angular/core';
import { type AnalyticsPage, browserPage } from '@telperion/analytics';
import { memoryPage } from '@telperion/analytics/testing/memory-page';

/**
 * The page analytics runs in: the browser document's, or an in-memory one during server-side rendering (where
 * nothing may load or be sent). `provideAnalyticsTesting()` replaces it in tests.
 */
export const ANALYTICS_PAGE = new InjectionToken<AnalyticsPage>('ANALYTICS_PAGE', {
  providedIn: 'root',
  factory: () => (isPlatformServer(inject(PLATFORM_ID)) ? memoryPage() : browserPage(inject(DOCUMENT))),
});
