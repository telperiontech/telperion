# @telperion/analytics

Consent-gated, privacy-first analytics for any framework. One RxJS flow takes the purposes the person granted, the pages they visit and the providers that are on, and does the rest:

- **Nothing before consent.** A provider loads only after every purpose it needs is granted. It loads once, with no inline snippet. When consent is taken back, it stops sending and its cookies are removed.
- **Pages without ids.** Page views carry the route pattern (`/drops/:id`) as path, address and title. The referrer is sent as its origin only, and there is no `user_id`.
- **Typed events.** Custom events are declared once, by augmenting an interface, so names and parameters are checked at compile time.
- **Providers as data.** Every provider (Google Analytics 4 today) goes through the same flow and names its Content-Security-Policy sources.

The library does **not** own consent. Apps ask in very different ways (a cookie banner, a settings page, a sign-up step), so the app keeps its own UI and stored answer, and hands analytics the purposes that are granted right now.

## Installation

```bash
pnpm add @telperion/analytics
```

Angular apps use it through [`@telperion/ng-pack/analytics`](../ng-pack/analytics/README.md).

## Entry points

| Entry point | Exports |
| --- | --- |
| `@telperion/analytics` (`/core`) | `Analytics`, `browserPage`, the types `AnalyticsPurposes`, `AnalyticsProvider`, `AnalyticsSession`, `AnalyticsPage`, `AnalyticsEvents` |
| `@telperion/analytics/privacy` | `pageView`, `referrerOrigin`, `PageView` |
| `@telperion/analytics/ga4` | `ga4`, `Ga4`, `ga4ConsentMode` |
| `@telperion/analytics/csp` | `analyticsCsp` |
| `@telperion/analytics/testing` | `memoryPage`, `recordingProvider` |

Every file is an entry point too (`@telperion/analytics/ga4/ga4`).

## Usage

```typescript
import { Analytics } from '@telperion/analytics';
import { ga4 } from '@telperion/analytics/ga4';
import { map } from 'rxjs';

const analytics = new Analytics({
  // from the app's own consent state
  purposes: consent$.pipe(map(answer => ({ analytics: answer === 'granted' }))),
  // one route pattern per navigation, never the URL
  pages: routePatterns$,
  // a falsy entry is off: no id, no analytics
  providers: [measurementId && ga4({ id: measurementId })],
});

analytics.run().subscribe();
```

- `purposes`: an `Observable` of `{ analytics?, ads?, functional? }`. A missing purpose is denied.
- `pages`: an `Observable` of route patterns, one per navigation. The latest one is held from the start, so the current page is sent as soon as consent comes.
- `providers`: a list, a `Promise` of one or an `Observable` (e.g. once a runtime config is loaded). Only the first list counts.
- `enabled`: an `Observable<boolean>` that tells whether any provider is on, e.g. to show the consent banner only then.
- `run()`: the whole behaviour. Subscribe while the app runs.

### The flow

For each provider:

1. **Before** its purposes are granted (also on start), its cookies are forgotten and nothing is sent.
2. **On the first grant**, it is installed, once.
3. **On every answer** after that, the installed provider hears the granted purposes. It hears each answer before the pages and events it allows.
4. **While granted**, it receives a page view for the current page and every later one, and every `track()` call. Pages and events that come while it is not granted are dropped, not queued.

### Custom events

```typescript
declare module '@telperion/analytics/core/events' {
  interface AnalyticsEvents {
    plan_chosen: { plan: 'free' | 'pro' };
  }
}

analytics.track('plan_chosen', { plan: 'pro' });
```

`AnalyticsEvents` is empty by default, so `track()` accepts nothing until the app declares its events. Keep ids, names and free text out of the parameters.

## Purposes and providers

| Purpose | Consent Mode v2 signals |
| --- | --- |
| `analytics` | `analytics_storage` |
| `ads` | `ad_storage`, `ad_user_data`, `ad_personalization` |
| `functional` | `functionality_storage`, `personalization_storage` |

`security_storage` is always granted.

### Google Analytics 4

```typescript
ga4({ id: 'G-XXXXXXXXXX', config?: { /* extra gtag config settings */ } })
```

- Requires `analytics`. `ads` and `functional` only change the Consent Mode signals it sends.
- On install it does these steps in order:
  1. Sets up `dataLayer` and `gtag`.
  2. Sends `consent default` with everything denied.
  3. Sends `set` with `send_page_view: false`, `allow_google_signals: false`, `allow_ad_personalization_signals: false`, a `page_location` without a path and the referrer's origin.
  4. Sends `js`, then `config` with the same settings.
  5. Loads `gtag.js`.
- The settings go to `set` as well as `config` because a measurement id's own container can set up its destination by itself and ignore `config` as a duplicate. `set` applies to every hit of the page either way.
- Each page view first `set`s `page_location` and `page_title`, then sends `page_view`. Event parameters alone reach only that event: the other hits, and batches, would carry the document's own address (query included) and title.
- `config` settings go over those defaults, in `set` and `config` alike. Loosen them only on purpose.
- A blocked `gtag.js` (a content blocker, the network) is not an error: nothing is sent.
- Forgetting removes `_ga` and `_ga_<id>` on the host and every parent domain.

### Writing a provider

A provider is an object with the purposes it `requires`, its `csp` sources, `install(page)`, which returns a session with `purposes`, `pageView` and `event`, and `forget(page)`. It reaches the page only through `AnalyticsPage`: origin, referrer origin, globals, `loadScript` and `expireCookies`. Page views reach it already scrubbed.

## Content-Security-Policy

```typescript
import { analyticsCsp } from '@telperion/analytics/csp';

const { scriptSrc, connectSrc, imgSrc } = analyticsCsp([measurementId && ga4({ id: measurementId })]);
```

It reads the providers' data only, so it runs in Node too. It names no source when every provider is off. For servers whose policy is written by a shell script, here are the sources:

| Provider | `script-src` | `connect-src` | `img-src` |
| --- | --- | --- | --- |
| Google Analytics 4 | `https://www.googletagmanager.com` | `https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com` | `https://*.google-analytics.com https://*.googletagmanager.com` |

No `'unsafe-inline'` is needed.

## Testing

```typescript
import { memoryPage, recordingProvider } from '@telperion/analytics/testing';

const provider = recordingProvider();
const analytics = new Analytics({ purposes, pages, providers: [provider], page: memoryPage() });

analytics.run().subscribe();
// provider.calls: install, purposes, pageView, event, forget, in order
// provider.pageViews, provider.events
```

`memoryPage()` keeps the globals in a plain object and records the scripts it loaded and the cookie patterns it expired. With `blocked: true`, script loads fail. A list of providers is read asynchronously, so wait a task before the first assertion.

## License

MIT
