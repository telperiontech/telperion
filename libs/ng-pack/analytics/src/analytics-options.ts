import { InjectionToken, type Signal } from '@angular/core';
import type { AnalyticsProviderInput, AnalyticsPurposes } from '@telperion/analytics';
import type { Observable } from 'rxjs';

/**
 * Options of `provideAnalytics()`
 */
export interface AnalyticsOptions {
  /** The purposes granted now, from the app's own consent state */
  readonly purposes: Signal<AnalyticsPurposes> | Observable<AnalyticsPurposes>;
  /**
   * The providers; falsy entries are off. A list, or a Promise or Observable of one, e.g. once the runtime config is
   * loaded; only the first list is used.
   */
  readonly providers:
    | readonly AnalyticsProviderInput[]
    | Promise<readonly AnalyticsProviderInput[]>
    | Observable<readonly AnalyticsProviderInput[]>;
}

/**
 * The options given to `provideAnalytics()`, read by {@link AnalyticsService}
 */
export const ANALYTICS_OPTIONS = new InjectionToken<AnalyticsOptions>('ANALYTICS_OPTIONS');
