# Analytics and consent

Design for the Telperion additions that every app with analytics needs: Angular apps first, then React apps, Chrome extensions and public websites. It generalizes what one app built by hand (Google Analytics 4 behind a consent banner). Status: agreed; order of work steps 1–3 are implemented (see each package's README for the full API).

## Principles

- **Analytics does not own consent.** Apps ask for consent in very different ways (a cookie banner, a terms step at sign-up, an extension's install page, "load this embed?"), and not all of it is about cookies. The library only reads *which purposes are granted right now*, as an input. The banner, the stored answer and the "change my answer" link stay in the app, built with what already exists (`ng-pack/storage-signals`, `elements/dialog`, `ng-ui`).
- **Nothing before consent.** No provider script and no request before the purposes it needs are granted. Taking the consent back stops sending and removes the provider's cookies.
- **Privacy by default.** The defaults are the strict ones. Loosening them is an explicit option.
- **One flow.** Every input form (value, signal, Observable) is lifted into an Observable at the boundary. Providers are data plus a few functions, so every provider takes the same path.

## Packages and entry points

### `@telperion/analytics` (new, framework-agnostic, RxJS)

It runs in browsers, extension pages and tests. Its dependency is `rxjs`.

| Subpath | Holds |
| --- | --- |
| `@telperion/analytics` (`/core`) | `Analytics`: the core flow. `browserPage()`. Types: `AnalyticsPurposes`, `AnalyticsProvider`, `AnalyticsSession`, `AnalyticsPage`, `AnalyticsEvents` (augmentable) |
| `@telperion/analytics/privacy` | Scrubbing: `referrerOrigin(url)` and `pageView(origin, path)` → `PageView`. Path, location and title are all the route pattern. |
| `@telperion/analytics/ga4` | `ga4({ id })`: gtag.js with Consent Mode v2 |
| `@telperion/analytics/ga4-mp` | (later) GA4 Measurement Protocol over `fetch`, for MV3 extensions that cannot load remote scripts |
| `@telperion/analytics/plausible`, `/umami`, `/cloudflare` | (later) |
| `@telperion/analytics/csp` | `analyticsCsp(providers)` → `{ scriptSrc, connectSrc, imgSrc }`: data only, readable from Node |
| `@telperion/analytics/testing` | `recordingProvider()`, which records every call, and `memoryPage()`, which records scripts and expired cookie patterns |

Core API:

```ts
/** Which purposes the person granted; a missing purpose is denied */
type AnalyticsPurposes = { analytics?: boolean; ads?: boolean; functional?: boolean };

class Analytics {
  constructor(options: {
    purposes: Observable<AnalyticsPurposes>;      // from the app's own consent state
    pages: Observable<string>;                    // route patterns, e.g. '/drops/:id'
    providers: MaybeAsync<(AnalyticsProvider | Falsy)[]>; // falsy entries are off; the first list counts
    page?: AnalyticsPage;                         // browserPage() by default; tests pass memoryPage()
  });
  readonly providers: Observable<AnalyticsProvider[]>;
  readonly enabled: Observable<boolean>;          // any provider on
  track<K extends keyof AnalyticsEvents>(name: K, params: AnalyticsEvents[K]): void;
  run(): Observable<never>;                       // the whole behaviour; subscribe while the app runs
}

interface AnalyticsProvider {
  readonly requires: readonly AnalyticsPurpose[]; // all must be granted before it loads or sends
  readonly csp: { scriptSrc?: string[]; connectSrc?: string[]; imgSrc?: string[] };
  install(page: AnalyticsPage): AnalyticsSession; // once, on the first grant
  forget(page: AnalyticsPage): void;              // whenever its purposes are not granted
}

interface AnalyticsSession {
  purposes(granted: AnalyticsPurposes): void;     // before the pages and events it allows
  pageView(view: PageView): void;
  event(event: AnalyticsEventData): void;
}
```

GA4 defaults, as the app this is drawn from built them:
- Consent Mode v2 `default` has everything denied.
- Purposes map to Consent Mode signals:
  - `analytics` → `analytics_storage`
  - `ads` → `ad_storage`, `ad_user_data`, `ad_personalization`
  - `functional` → `functionality_storage`, `personalization_storage`
  - `security_storage` is always granted.
- Tag settings: `send_page_view: false`, `allow_google_signals: false`, `allow_ad_personalization_signals: false`. They go to `gtag('set', …)` as well as `config`: a measurement id's own container can set up its destination by itself and then ignores `config` as a duplicate, which sent an automatic `page_view` and the document's full URL.
- Each page view `set`s `page_location` and `page_title` before its `page_view` event. Event parameters reach only that event; the other hits (engagement, batches) carry whatever was `set`, and the document's own URL and title without it.
- No inline snippet: `dataLayer`/`gtag` are set up by code, then gtag.js is loaded.
- `_ga`/`_ga_<id>` cookies are expired on revoke, across the host and its parent domains.

Cookieless providers (Plausible, Umami, Cloudflare) still require `analytics` by default. Running them without consent is an explicit `consentFree: true`.

### `@telperion/dom-utils` additions

| Subpath | API |
| --- | --- |
| `@telperion/dom-utils/script` | `loadScript(src, options?)`: appends an async `<script>` once per `src` and document, and resolves on `load` / rejects with `ScriptLoadError` |
| `@telperion/dom-utils/cookie` | `expireCookies(match, options?)`: expires the cookies whose names match (a name or a `RegExp`), for the host-only scope and every parent domain of `location.hostname`, on the given paths (the browser ignores scopes it would not allow) |

### `@telperion/ng-pack` additions

| Subpath | API |
| --- | --- |
| `@telperion/ng-pack/router` | `routePattern()`: the active route's pattern as a signal (`/drops/:id`), never the URL itself; `routePatternOf(snapshot.root)` for one navigation |
| `@telperion/ng-pack/analytics` | `provideAnalytics(options \| () => options)` with `purposes` (a signal or an Observable) and `providers` (a list, Promise or Observable). Page views come from `routePatternOf()` on each `NavigationEnd`. `AnalyticsService` has `enabled` and `track()`. `provideAnalyticsTesting(page?)` runs it against an in-memory page; during SSR nothing loads or is sent. |

Example (consent kept by the app):

```ts
provideAnalytics(() => {
  const answer = localStorageSignal<'granted' | 'denied'>('consent', 'analytics');

  return {
    purposes: computed(() => ({ analytics: answer() === 'granted' })),
    providers: inject(AppConfig).value$.pipe(map(config => [config.gaMeasurementId && ga4({ id: config.gaMeasurementId })])),
  };
});
```

A provider with no id (empty config) is a falsy entry, so it is left out. The app then has analytics off (`enabled()` is `false`): it shows no banner and makes no requests.

### `@telperion/react-utils` addition (later)

`@telperion/react-utils/analytics`: `<AnalyticsProvider purposes={…} pages={…} providers={…}>` and `useTrack()`, built on `useSubscribe` over the core `Analytics`.

### Content-Security-Policy

- The origins come from `@telperion/analytics/csp`, as data, only for the providers that are configured.
- `@telperion/nest-pack/spa` gets an option to add them to the policy it serves.
- nginx images whose entrypoint is a shell script cannot import JS. The package README lists each provider's origins in a table, so those scripts can keep a short hand-written list that is only filled in when an id is set.

## Privacy defaults

- **Page path:** the route pattern. Query, fragment and parameter values never leave the app. `page_location` is `origin + pattern`, and `page_title` is the pattern, because a title could name a user's file.
- **Referrer:** the origin only.
- **No `user_id`,** no Google signals, no ad personalization.
- **Custom events** are declared by augmenting `AnalyticsEvents`, so their names and parameters are checked at compile time. There are no client-side runtime checks.

## What stays in the app

- The consent UI (banner, settings page, onboarding step) and its copy, including the privacy policy link.
- The stored answer, e.g. `localStorageSignal`, `cookieStorageSignal`, or `chromeLocalStorageSignal` in extensions.
- "Ask again" (a footer link that reopens the banner).
- Legal pages.

Possible later, once two or three apps show the same need: versioned and expiring values in `reactive-storage` / `storage-signals`, e.g. `localStorageSignal(store, key, { version, maxAge })`, where a stored value from another version or past its age reads as `undefined`. That covers "ask again when the policy changes or after 12 months" for consent and for anything else. Consent records on the server (proof of consent, GDPR Art. 7(1)) are also written in the app that first needs them, and moved to `nest-pack` / `go-kit` only when the pattern repeats.

## Testing

- The core takes an `AnalyticsPage` (origin, referrer origin, globals, script loading, cookies), so tests run without a DOM. `@telperion/analytics/testing` supplies a recording provider and an in-memory page.
- Covered:
  - nothing loads or is sent before a grant, after a denial, or with no id;
  - install happens once;
  - page views follow navigation;
  - revoking forgets cookies;
  - paths are scrubbed.
- `provideAnalyticsTesting()` replaces the providers with the recording one in Angular tests.

## Order of work

1. Small independent pieces: `dom-utils/script`, `dom-utils/cookie`, `ng-pack/router` `routePattern()`.
2. `@telperion/analytics` core: the flow, `privacy`, `ga4`, `csp`, `testing`.
3. `@telperion/ng-pack/analytics`.
4. Move the app this was drawn from onto the library (its consent banner stays its own).
5. Later: `react-utils/analytics`, `ga4-mp` for extensions, Plausible / Umami / Cloudflare, `nest-pack/spa` CSP option, versioned storage values, server-side consent records.
