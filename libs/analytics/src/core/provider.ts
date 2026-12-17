import type { PageView } from '@telperion/analytics/privacy/page-view';

import type { AnalyticsEventData } from './events';
import type { AnalyticsPage } from './page';
import type { AnalyticsPurpose, AnalyticsPurposes } from './purposes';

/**
 * The Content-Security-Policy sources a provider needs, by directive
 */
export interface AnalyticsCsp {
  readonly scriptSrc?: readonly string[];
  readonly connectSrc?: readonly string[];
  readonly imgSrc?: readonly string[];
}

/**
 * An analytics service (Google Analytics 4, Plausible, …): what it needs consent for, the sources it loads from,
 * and how it is loaded and forgotten. Providers are plain objects, so every provider goes through the same flow of
 * {@link Analytics}.
 */
export interface AnalyticsProvider {
  /** The purposes that must all be granted before it may load or send anything */
  readonly requires: readonly AnalyticsPurpose[];
  /** Its Content-Security-Policy sources */
  readonly csp: AnalyticsCsp;
  /** Loads it: called once, on the first grant of its purposes */
  install(page: AnalyticsPage): AnalyticsSession;
  /** Removes what it keeps in the browser (its cookies): called whenever its purposes are not granted */
  forget(page: AnalyticsPage): void;
}

/**
 * A loaded provider: it receives the purposes as they change, and page views and events while its purposes are
 * granted
 */
export interface AnalyticsSession {
  /** The purposes granted now, on install and on every change */
  purposes(granted: AnalyticsPurposes): void;
  /** A page view, already scrubbed (see `@telperion/analytics/privacy`) */
  pageView(view: PageView): void;
  /** A custom event of {@link AnalyticsEvents} */
  event(event: AnalyticsEventData): void;
}

/**
 * A provider, or a falsy value for one that is off (e.g. `id && ga4({ id })` with no id configured)
 */
export type AnalyticsProviderInput = AnalyticsProvider | null | undefined | false | '';
