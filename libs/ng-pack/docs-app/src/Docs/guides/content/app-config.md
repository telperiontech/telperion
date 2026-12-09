## The deployed config

Many apps read their settings (API base URL, feature flags) from a JSON file written at deploy time, so one build runs everywhere. `defineRuntimeConfig()` turns that file into an injection token, provided in root, that loads it the first time it is injected.

```ts
import { defineRuntimeConfig } from '@telperion/ng-pack/runtime-config';

export interface Env {
  apiBaseUrl: string;
  paymentEnvironment: 'sandbox' | 'production';
}

export const AppConfig = defineRuntimeConfig<Env>({
  url: '/environment.json', // the default
  normalize: (raw) => {
    const env = (raw ?? {}) as Partial<Record<keyof Env, unknown>>;

    return {
      apiBaseUrl: String(env.apiBaseUrl ?? ''),
      paymentEnvironment: env.paymentEnvironment === 'production' ? 'production' : 'sandbox',
    };
  },
});
```

`normalize` turns the raw JSON into the app's config; the library checks no shape. The token gives `value()`, `loaded()` and `error()` as signals, and `value$`, which replays the config once it is loaded.

```ts
readonly apiBaseUrl = computed(() => inject(AppConfig).value()?.apiBaseUrl ?? '');
```

The file is loaded with `fetch`, not `HttpClient`, so interceptors that need the config, such as the [API services](./api), can wait for `value$` without waiting for themselves. To start the app only once the config is there, add `provideRuntimeConfig(AppConfig)`.

On the server (SSR or prerendering) there is no page origin to fetch `/environment.json` from. Give the server config the values directly, from a file or from an absolute URL; the browser still loads the deployed file at start:

```ts
// app.config.server.ts
provideRuntimeConfigSource(AppConfig, () => ({ apiBaseUrl: 'https://api.example.com' }));
```

## The document head

`provideSeo()` keeps the title, the meta description, the Open Graph and Twitter card tags, `robots` and the canonical URL in step with the active route: while prerendering, on the server, and after client-side navigation.

```ts
provideSeo({
  origin: 'https://example.com',
  siteName: 'Acme',
  titleTemplate: '%s · Acme',
  defaults: { description: 'Tools for makers.', image: { url: '/og.png', alt: 'The Acme logo' } },
});
```

Pages set their part in route `data`. A route inherits from its parents, and the deepest value wins:

```ts
export const routes: Routes = [
  { path: '', component: HomePage, data: Seo.data({ title: 'Acme — tools for makers', titleTemplate: false }) },
  { path: 'pricing', component: PricingPage, data: Seo.data({ title: 'Pricing', description: 'Plans for every team.' }) },
  { path: 'drafts', component: DraftsPage, data: { ...Seo.data({ title: 'Drafts', robots: 'noindex' }), role: 'editor' } },
];
```

The canonical URL and `og:url` are `origin` plus the route's path, without query and fragment. A tag the next page leaves unset is removed. `inject(Seo).page` is the active page as a signal, e.g. for JSON-LD.
