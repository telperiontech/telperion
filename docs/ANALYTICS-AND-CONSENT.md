# Analytics and consent

Design for the Telperion additions that every app with analytics needs: Angular apps first, then React apps, Chrome extensions and public websites. It generalizes what one app built by hand (Google Analytics 4 behind a consent banner). Status: agreed outline, not implemented yet.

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
| `@telperion/analytics` | `analytics(options)`: the core flow. Types: `AnalyticsPurposes`, `PageView`, `AnalyticsProvider`, `AnalyticsEvents` (augmentable) |
| `@telperion/analytics/privacy` | Scrubbing: `referrerOrigin(url)` and `pageView(origin, path)`. Path, location and title are all the route pattern. |
| `@telperion/analytics/providers/ga4` | `ga4({ id })`: gtag.js with Consent Mode v2 |
| `@telperion/analytics/providers/ga4-mp` | (later) GA4 Measurement Protocol over `fetch`, for MV3 extensions that cannot load remote scripts |
| `@telperion/analytics/providers/plausible`, `…/umami`, `…/cloudflare` | (later) |
| `@telperion/analytics/csp` | `analyticsCsp(providers)` → `{ scriptSrc, connectSrc, imgSrc }`: data only, readable from Node |
| `@telperion/analytics/testing` | `recordingProvider()`, which records every call, and an in-memory page (cookies via `MemoryCookieJar`) |

Core API sketch:

```ts
/** Which purposes the person granted; a missing purpose is denied */
interface AnalyticsPurposes { analytics?: boolean; ads?: boolean; functional?: boolean }

interface AnalyticsOptions {
  purposes: Observable<AnalyticsPurposes>;  // from the app's own consent state
  pages: Observable<string>;                // route patterns, e.g. '/drops/:id'
  providers: AnalyticsProvider[];
  page?: AnalyticsPage;                     // the browser's by default; tests pass their own
}

interface AnalyticsProvider {
  /** Purposes it needs before it may load or send anything */
  readonly requires: readonly (keyof AnalyticsPurposes)[];
  /** Origins for the Content-Security-Policy */
  readonly csp: { scriptSrc?: string[]; connectSrc?: string[]; imgSrc?: string[] };
  /** Loads the provider: called once, on the first grant */
  install(page: AnalyticsPage): ProviderSession;
}

interface ProviderSession {
  purposes(granted: AnalyticsPurposes): void;   // e.g. gtag('consent', 'update', …)
  pageView(view: PageView): void;
  event<K extends keyof AnalyticsEvents>(name: K, params: AnalyticsEvents[K]): void;
  forget(): void;                                // remove its cookies
}

/** The whole behaviour as one Observable: subscribe while the app runs */
function analytics(options: AnalyticsOptions): Observable<unknown>;
/** Typed custom events, also for the app to call */
function track<K extends keyof AnalyticsEvents>(name: K, params: AnalyticsEvents[K]): void;
```

GA4 defaults, as the app this is drawn from built them:
- Consent Mode v2 `default` has everything denied.
- Purposes map to Consent Mode signals:
  - `analytics` → `analytics_storage`
  - `ads` → `ad_storage`, `ad_user_data`, `ad_personalization`
  - `functional` → `functionality_storage`, `personalization_storage`
  - `security_storage` is always granted.
- Tag settings: `send_page_view: false`, `allow_google_signals: false`, `allow_ad_personalization_signals: false`.
- No inline snippet: `dataLayer`/`gtag` are set up by code, then gtag.js is loaded.
- `_ga`/`_ga_<id>` cookies are expired on revoke, across the host and its parent domains.

Cookieless providers (Plausible, Umami, Cloudflare) still require `analytics` by default. Running them without consent is an explicit `consentFree: true`.

### `@telperion/dom-utils` additions

| Subpath | API |
| --- | --- |
| `@telperion/dom-utils/script` | `loadScript(src, options?)`: appends an async `<script>` once per `src`, and resolves on `load` / rejects on `error` |
| `@telperion/dom-utils/cookie` | `expireCookies(match, options?)`: expires the cookies whose names match, for the host-only scope and every parent domain of `location.hostname` (the browser ignores scopes it would not allow) |

### `@telperion/ng-pack` additions

| Subpath | API |
| --- | --- |
| `@telperion/ng-pack/router` | `routePattern()`: the active route's pattern as a signal (`/drops/:id`), never the URL itself |
| `@telperion/ng-pack/analytics` | `provideAnalytics({ purposes, providers })`, where `purposes` runs in an injection context and returns a signal or an Observable. Page views come from `routePattern()` on each `NavigationEnd`. Also `injectTrack()` for typed events and `provideAnalyticsTesting()`. |

Example (consent kept by the app):

```ts
const answer = localStorageSignal<{ analytics: boolean }>('consent', 'cookies');

provideAnalytics({
  purposes: () => computed(() => ({ analytics: answer()?.analytics === true })),
  providers: [ga4({ id: inject(AppConfig).value()?.gaMeasurementId })],
});
```

A provider with no id (empty config) is left out: the app has analytics off, so it shows no banner and makes no requests.

### `@telperion/react-utils` addition (later)

`@telperion/react-utils/analytics`: `<AnalyticsProvider purposes={…} pages={…} providers={…}>` and `useTrack()`, built on `useSubscribe`.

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

- The core takes an `AnalyticsPage` (origin, referrer, script loading, cookies), so tests run without a DOM. `@telperion/analytics/testing` supplies a recording provider and an in-memory page.
- Covered:
  - nothing loads or is sent before a grant, after a denial, or with no id;
  - install happens once;
  - page views follow navigation;
  - revoking forgets cookies;
  - paths are scrubbed.
- `provideAnalyticsTesting()` replaces the providers with the recording one in Angular tests.

## Order of work

1. Small independent pieces: `dom-utils/script`, `dom-utils/cookie`, `ng-pack/router` `routePattern()`.
2. `@telperion/analytics` core: the flow, `privacy`, `providers/ga4`, `csp`, `testing`.
3. `@telperion/ng-pack/analytics`.
4. Move the app this was drawn from onto the library (its consent banner stays its own).
5. Later: `react-utils/analytics`, `providers/ga4-mp` for extensions, Plausible / Umami / Cloudflare, `nest-pack/spa` CSP option, versioned storage values, server-side consent records.
