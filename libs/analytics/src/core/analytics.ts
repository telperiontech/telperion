import { compact } from '@telperion/js-utils/array/compact';
import { fromMaybeAsync, type MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import { distinctUntilChanged, EMPTY, filter, ignoreElements, map, merge, type Observable, shareReplay, Subject, switchMap, take, tap } from 'rxjs';

import { pageView } from '@telperion/analytics/privacy/page-view';

import { browserPage } from './browser-page';
import type { AnalyticsEventData, AnalyticsEvents } from './events';
import type { AnalyticsPage } from './page';
import type { AnalyticsProvider, AnalyticsProviderInput, AnalyticsSession } from './provider';
import type { AnalyticsPurpose, AnalyticsPurposes } from './purposes';

/**
 * Options of {@link Analytics}
 */
export interface AnalyticsOptions {
  /** The purposes granted now, from the app's own consent state */
  readonly purposes: Observable<AnalyticsPurposes>;
  /**
   * The pages, one value per navigation: route patterns (`/drops/:id`), never the URL itself. The latest page is
   * held from the start, so it is sent once consent comes.
   */
  readonly pages: Observable<string>;
  /**
   * The providers, now or later (e.g. once the runtime config is loaded); falsy entries are off. Only the first list
   * is used.
   */
  readonly providers: MaybeAsync<readonly AnalyticsProviderInput[]>;
  /** The page analytics runs in; the browser's by default */
  readonly page?: AnalyticsPage;
}

/**
 * Consent-gated analytics as one flow, the same for every provider:
 *
 * - nothing of a provider loads before all the purposes it `requires` are granted; then it is installed, once;
 * - the provider receives the granted purposes on install and on every change;
 * - while its purposes are granted it receives a page view for the current page and every later one, and the
 *   events of {@link track}; before and between, they are dropped, not queued;
 * - whenever its purposes are not granted it forgets its cookies, also on start, for ones left from earlier visits.
 *
 * Page views carry the route pattern as path, address and title, and the referrer's origin only
 * (`@telperion/analytics/privacy`).
 *
 * ```ts
 * import { Analytics } from '@telperion/analytics';
 * import { ga4 } from '@telperion/analytics/ga4';
 *
 * const analytics = new Analytics({
 *   purposes: consent$.pipe(map(answer => ({ analytics: answer === 'granted' }))),
 *   pages: routePatterns$,
 *   providers: [measurementId && ga4({ id: measurementId })],
 * });
 *
 * analytics.run().subscribe();
 * analytics.track('plan_chosen', { plan: 'pro' });
 * ```
 */
export class Analytics {
  /** The providers that are on: the first list given, without the falsy entries */
  readonly providers: Observable<AnalyticsProvider[]>;
  /** Whether any provider is on, e.g. to show a consent banner only then */
  readonly enabled: Observable<boolean>;

  readonly #options: AnalyticsOptions;
  readonly #events = new Subject<AnalyticsEventData>();

  constructor(options: AnalyticsOptions) {
    this.#options = options;
    this.providers = fromMaybeAsync(options.providers).pipe(
      take(1),
      map(providers => compact(providers)),
      shareReplay(1),
    );
    this.enabled = this.providers.pipe(map(providers => providers.length > 0));
  }

  /**
   * Sends a custom event of {@link AnalyticsEvents} to the providers whose purposes are granted now
   *
   * @param name The event's name
   * @param params Its parameters
   */
  track<K extends keyof AnalyticsEvents>(name: K, params: AnalyticsEvents[K]): void {
    this.#events.next({ name, params });
  }

  /**
   * The whole behaviour: subscribe while the app runs, unsubscribe to stop sending
   *
   * @returns An Observable that never emits
   */
  run(): Observable<never> {
    const page = this.#options.page ?? browserPage();
    const purposes = this.#options.purposes.pipe(distinctUntilChanged(Analytics.#samePurposes), Analytics.#share());
    const pages = this.#options.pages.pipe(Analytics.#share());
    const flows = this.providers.pipe(switchMap(providers => merge(...providers.map(provider => Analytics.#flow(provider, page, purposes, pages, this.#events)))));

    return merge(pages, flows).pipe(ignoreElements());
  }

  /** Every purpose a provider can require */
  static readonly #PURPOSES: readonly AnalyticsPurpose[] = ['analytics', 'ads', 'functional'];

  /**
   * One provider's flow: install on the first grant; then the purposes, and pages and events while granted;
   * forget whenever not granted. The installed provider hears each answer before the pages it gates, so a page view
   * always follows the consent update that allows it.
   */
  static #flow(provider: AnalyticsProvider, page: AnalyticsPage, purposes: Observable<AnalyticsPurposes>, pages: Observable<string>, events: Observable<AnalyticsEventData>): Observable<unknown> {
    const allows = (granted: AnalyticsPurposes) => provider.requires.every(purpose => granted[purpose] === true);
    const allowed = purposes.pipe(map(allows), distinctUntilChanged(), Analytics.#share());
    const session = allowed.pipe(
      filter(on => on),
      take(1),
      map(() => provider.install(page)),
    );
    const sends = (installed: AnalyticsSession) => {
      const gate = purposes.pipe(
        tap(granted => installed.purposes(granted)),
        map(allows),
        distinctUntilChanged(),
        Analytics.#share(),
      );
      const whileAllowed = <T>(source: Observable<T>) => gate.pipe(switchMap(on => (on ? source : EMPTY)));

      return merge(
        whileAllowed(pages).pipe(tap(path => installed.pageView(pageView(page.origin, path)))),
        whileAllowed(events).pipe(tap(event => installed.event(event))),
      );
    };

    return merge(
      allowed.pipe(
        filter(on => !on),
        tap(() => provider.forget(page)),
      ),
      session.pipe(switchMap(sends)),
    );
  }

  /** Whether two answers grant the same purposes */
  static #samePurposes(a: AnalyticsPurposes, b: AnalyticsPurposes): boolean {
    return Analytics.#PURPOSES.every(purpose => (a[purpose] === true) === (b[purpose] === true));
  }

  /** Shares a source between the flows and replays its latest value to later subscribers */
  static #share<T>() {
    return shareReplay<T>({ bufferSize: 1, refCount: true });
  }
}
