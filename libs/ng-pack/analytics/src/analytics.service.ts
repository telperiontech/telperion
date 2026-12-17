import { inject, Injectable, type Signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { Analytics, type AnalyticsEvents } from '@telperion/analytics';
import { routePatternOf } from '@telperion/ng-pack/router';
import { toObservable } from '@telperion/ng-pack/utils';
import { filter, map } from 'rxjs';

import { ANALYTICS_OPTIONS } from './analytics-options';
import { ANALYTICS_PAGE } from './analytics-page';

/**
 * Consent-gated analytics of an Angular app, started by `provideAnalytics()`: the `Analytics` flow of
 * `@telperion/analytics` over the purposes the app grants and the router's pages. Every completed navigation is a
 * page, sent as its route pattern (`/drops/:id`), so no id, query or fragment of the URL leaves the app.
 *
 * Inject it to send custom events, and to know whether analytics is on at all:
 *
 * ```ts
 * readonly #analytics = inject(AnalyticsService);
 * readonly showBanner = computed(() => this.#analytics.enabled() && this.answer() === undefined);
 *
 * choose(plan: 'free' | 'pro') {
 *   this.#analytics.track('plan_chosen', { plan });
 * }
 * ```
 */
@Injectable()
export class AnalyticsService {
  readonly #analytics: Analytics;

  /** Whether any provider is on (`false` until the providers are known) */
  readonly enabled: Signal<boolean>;

  constructor() {
    const options = inject(ANALYTICS_OPTIONS);
    const router = inject(Router);

    this.#analytics = new Analytics({
      purposes: toObservable(options.purposes),
      pages: router.events.pipe(
        filter(event => event instanceof NavigationEnd),
        map(() => routePatternOf(router.routerState.snapshot.root)),
      ),
      providers: toObservable(options.providers),
      page: inject(ANALYTICS_PAGE),
    });
    this.enabled = toSignal(this.#analytics.enabled, { initialValue: false });
    this.#analytics.run().pipe(takeUntilDestroyed()).subscribe();
  }

  /**
   * Sends a custom event of `AnalyticsEvents` to the providers whose purposes are granted now
   *
   * @param name The event's name
   * @param params Its parameters
   */
  track<K extends keyof AnalyticsEvents>(name: K, params: AnalyticsEvents[K]): void {
    this.#analytics.track(name, params);
  }
}
