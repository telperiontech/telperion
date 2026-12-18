import type { AnalyticsPage } from '@telperion/analytics/core/page';
import type { AnalyticsCsp, AnalyticsProvider, AnalyticsSession } from '@telperion/analytics/core/provider';
import type { AnalyticsPurpose } from '@telperion/analytics/core/purposes';

import { ga4ConsentMode } from './consent-mode';
import { type Gtag, Ga4Session } from './ga4-session';

/**
 * Options of {@link ga4}
 */
export interface Ga4Options {
  /** The measurement id (`G-…`) */
  readonly id: string;
  /**
   * Settings of the tag's `config` command, over the private defaults (no automatic page view, no Google signals,
   * no ad personalization). Loosen them only on purpose.
   */
  readonly config?: Readonly<Record<string, unknown>>;
}

/**
 * Google Analytics 4 through gtag.js, with no inline snippet: on install it sets up `dataLayer` and `gtag`, sets
 * Consent Mode v2 defaults with everything denied, gives the tag settings to the whole page (`set`) and to `config`,
 * and only then loads gtag.js. Each page view `set`s its address and title first, so every hit carries the app's page,
 * not the document's. It requires the `analytics` purpose; `ads` and `functional` only change the Consent Mode
 * signals it sends. Its cookies (`_ga`, `_ga_<id>`) are removed whenever `analytics` is not granted.
 */
export class Ga4 implements AnalyticsProvider {
  /** gtag.js and the hosts GA4 sends to (Google's published Content-Security-Policy sources for GA4) */
  static readonly CSP: AnalyticsCsp = {
    scriptSrc: ['https://www.googletagmanager.com'],
    connectSrc: ['https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com'],
    imgSrc: ['https://*.google-analytics.com', 'https://*.googletagmanager.com'],
  };

  readonly requires: readonly AnalyticsPurpose[] = ['analytics'];
  readonly csp = Ga4.CSP;

  readonly #options: Ga4Options;

  constructor(options: Ga4Options) {
    this.#options = options;
  }

  install(page: AnalyticsPage): AnalyticsSession {
    const { id, config } = this.#options;
    const dataLayer = (page.globals['dataLayer'] ??= []) as unknown[];
    // gtag.js reads the Arguments object of each call from the dataLayer, not an array
    const gtag: Gtag = function () {
      dataLayer.push(arguments);
    };

    page.globals['gtag'] = gtag;

    const settings = { ...Ga4.#settings(page), ...config };
    gtag('consent', 'default', ga4ConsentMode({}));
    // A measurement id's own container can set up its destination by itself and then ignore `config` as a duplicate,
    // so the settings go to `set` as well: they apply to every hit of the page, whoever configured the destination
    gtag('set', settings);
    gtag('js', new Date());
    gtag('config', id, settings);
    // A blocked gtag.js (a content blocker, the network) only means nothing is sent: the commands stay queued
    page.loadScript(`${Ga4.#SCRIPT}?id=${encodeURIComponent(id)}`).catch(() => undefined);

    return new Ga4Session(gtag);
  }

  forget(page: AnalyticsPage): void {
    page.expireCookies(Ga4.#COOKIES);
  }

  static readonly #SCRIPT = 'https://www.googletagmanager.com/gtag/js';
  /** `_ga` and `_ga_<container id>` */
  static readonly #COOKIES = /^_ga(_|$)/;

  /** No automatic page view, no Google signals or ad personalization, addresses without ids */
  static #settings(page: AnalyticsPage): Record<string, unknown> {
    return {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: `${page.origin}/`,
      page_referrer: page.referrer,
    };
  }
}

/**
 * Google Analytics 4 as an analytics provider (see {@link Ga4})
 *
 * ```ts
 * providers: [measurementId && ga4({ id: measurementId })]
 * ```
 *
 * @param options The measurement id and extra tag settings
 * @returns The provider
 */
export function ga4(options: Ga4Options): Ga4 {
  return new Ga4(options);
}
