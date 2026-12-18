import type { AnalyticsEventData } from '@telperion/analytics/core/events';
import type { AnalyticsSession } from '@telperion/analytics/core/provider';
import type { AnalyticsPurposes } from '@telperion/analytics/core/purposes';
import type { PageView } from '@telperion/analytics/privacy/page-view';

import { ga4ConsentMode } from './consent-mode';

/** gtag.js's command function */
export type Gtag = (...args: unknown[]) => void;

/**
 * A loaded GA4 tag: consent updates, page views and events as gtag commands
 */
export class Ga4Session implements AnalyticsSession {
  readonly #gtag: Gtag;

  constructor(gtag: Gtag) {
    this.#gtag = gtag;
  }

  purposes(granted: AnalyticsPurposes): void {
    this.#gtag('consent', 'update', ga4ConsentMode(granted));
  }

  /**
   * Sets the page's address and title for every later hit (`set`), then sends the `page_view`: event parameters alone
   * reach only that event, while gtag.js sends its other hits, and batches, with the page's own address and title
   */
  pageView(view: PageView): void {
    const page = { page_location: view.location, page_title: view.title };
    this.#gtag('set', page);
    this.#gtag('event', 'page_view', { page_path: view.path, ...page });
  }

  event(event: AnalyticsEventData): void {
    this.#gtag('event', event.name, event.params);
  }
}
