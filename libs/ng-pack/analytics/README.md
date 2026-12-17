# @telperion/ng-pack/analytics

Consent-gated, privacy-first analytics for Angular apps: the flow of [`@telperion/analytics`](../../analytics/README.md) over the purposes your app grants and the router's pages.

- Nothing of a provider loads before its purposes are granted. When consent is taken back, it stops sending and its cookies are removed.
- Every completed navigation is a page view, sent as the route pattern (`/drops/:id`), so no id, query or fragment of the URL leaves the app.
- Consent stays in the app: its banner, its stored answer, its "Cookies" link. Analytics only reads the purposes that are granted right now.

## `provideAnalytics`

```typescript
import { computed, inject } from '@angular/core';
import { provideRouter } from '@angular/router';
import { ga4 } from '@telperion/analytics/ga4';
import { provideAnalytics } from '@telperion/ng-pack/analytics';
import { localStorageSignal } from '@telperion/ng-pack/storage-signals';
import { map } from 'rxjs';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideAnalytics(() => {
      const answer = localStorageSignal<'granted' | 'denied'>('consent', 'analytics');

      return {
        purposes: computed(() => ({ analytics: answer() === 'granted' })),
        providers: inject(AppConfig).value$.pipe(map(config => [config.gaMeasurementId && ga4({ id: config.gaMeasurementId })])),
      };
    }),
  ],
};
```

`provideAnalytics(options: AnalyticsOptions | (() => AnalyticsOptions)): EnvironmentProviders`

- `purposes`: a `Signal` or an `Observable` of `{ analytics?, ads?, functional? }`, derived from the app's own consent state.
- `providers`: a list, or a `Promise` or `Observable` of one (e.g. from the runtime config). Falsy entries are off, and only the first list is used.
- A function as options runs once in an injection context, so it may `inject()`.
- Analytics starts with the app, before the first navigation. During server-side rendering nothing loads or is sent.

## `AnalyticsService`

```typescript
export class Shell {
  readonly #analytics = inject(AnalyticsService);
  readonly #answer = localStorageSignal<'granted' | 'denied'>('consent', 'analytics');
  readonly #reviewing = signal(false);

  // the app's own banner: only when analytics is on, and there is no answer yet or the person asked to change it
  readonly asking = computed(() => this.#analytics.enabled() && (this.#reviewing() || this.#answer() === undefined));

  choose(plan: 'free' | 'pro') {
    this.#analytics.track('plan_chosen', { plan });
  }
}
```

- `enabled: Signal<boolean>`: whether any provider is on. It is `false` until the providers are known.
- `track(name, params)`: sends a custom event to the providers whose purposes are granted now. It is dropped otherwise. Declare the events by augmenting `AnalyticsEvents`:

```typescript
declare module '@telperion/analytics/core/events' {
  interface AnalyticsEvents {
    plan_chosen: { plan: 'free' | 'pro' };
  }
}
```

## Content-Security-Policy

The page needs the providers' sources: use `analyticsCsp()` of `@telperion/analytics/csp`, or see its table. Google Analytics 4 needs no `'unsafe-inline'`.

## Testing

```typescript
import { recordingProvider } from '@telperion/analytics/testing';
import { provideAnalytics, provideAnalyticsTesting } from '@telperion/ng-pack/analytics';

const provider = recordingProvider();

TestBed.configureTestingModule({
  providers: [provideRouter(routes), provideAnalytics({ purposes: of({ analytics: true }), providers: [provider] }), provideAnalyticsTesting()],
});
// provider.pageViews, provider.events, provider.calls
```

`provideAnalyticsTesting(page?)` runs analytics against an in-memory page (`memoryPage()`), which records scripts and cookies instead of touching the document.
