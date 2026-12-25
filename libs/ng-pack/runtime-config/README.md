# @telperion/ng-pack/runtime-config

The deployed config of an app (e.g. `/environment.json`, written at deploy time) as signals and an `Observable`.

## Features

- 📦 **One token per config** — `defineRuntimeConfig()` returns an injection token provided in root; the config loads the first time it is injected
- 🚦 **Signals** — `value`, `loaded`, `error`
- ⏳ **`value$`** — the config once loaded, replayed; interceptors and guards can wait for it
- 🧹 **Your normalization** — `normalize` turns the raw JSON into the app's config (defaults, trimming, allowed values); the library checks no shape
- 🛑 **Optional start gate** — `provideRuntimeConfig()` holds the app's start until the config is loaded
- 🖥️ **SSR and prerendering** — `provideRuntimeConfigSource()` gives the server the config directly (a value, a Promise or an Observable), so a relative URL with no page origin never blocks the server
- 🔌 **No interceptor loop** — loaded with `fetch`, so `HttpClient` interceptors that need the config do not wait for themselves

## Installation

This is a secondary entry point of `@telperion/ng-pack`. Import from `@telperion/ng-pack/runtime-config`.

```bash
npm install @telperion/ng-pack
```

## Usage

```ts
// app-config.ts
import { defineRuntimeConfig } from '@telperion/ng-pack/runtime-config';
import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';

export interface Env {
  apiBaseUrl: string;
  paddleEnvironment: 'sandbox' | 'production';
}

export const AppConfig = defineRuntimeConfig<Env>({
  url: '/environment.json', // default
  normalize: raw => {
    const env = (raw ?? {}) as Partial<Record<keyof Env, unknown>>;

    return {
      apiBaseUrl: withoutTrailingSlash(String(env.apiBaseUrl ?? '')),
      paddleEnvironment: env.paddleEnvironment === 'production' ? 'production' : 'sandbox',
    };
  },
});
```

```ts
// anywhere
readonly #config = inject(AppConfig);
readonly apiBaseUrl = computed(() => this.#config.value()?.apiBaseUrl ?? '');
```

```ts
// with @telperion/ng-pack/http: requests wait until the config is loaded
provideApi({ services: { '': () => inject(AppConfig).value$.pipe(map(config => config.apiBaseUrl)) } })
```

To start the app only once the config is there (and not at all when it can't be loaded):

```ts
export const appConfig: ApplicationConfig = {
  providers: [provideRuntimeConfig(AppConfig)],
};
```

## Server-side rendering and prerendering (SSG)

On the server there is no page origin, so a relative `fetch('/environment.json')` cannot work, and with
`provideRuntimeConfig()` the server would not start. Give the server its config with
`provideRuntimeConfigSource()` in the server config; the browser keeps fetching `url` at start.

```ts
// app.config.server.ts
import { mergeApplicationConfig, type ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { provideRuntimeConfigSource } from '@telperion/ng-pack/runtime-config';

import { AppConfig } from './app-config';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    // Prerendered pages are built once: give them build-time values, not the deployed ones
    provideRuntimeConfigSource(AppConfig, () => ({ apiBaseUrl: 'https://api.example.com' })),
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
```

The source returns the raw config (it still goes through `normalize`) as a value, a Promise or an
Observable (its first value is used). It is called with `{ url, abortSignal }` in an injection context, so
it can also read a file or fetch an absolute URL:

```ts
import { readFile } from 'node:fs/promises';

provideRuntimeConfigSource(AppConfig, () => readFile('public/environment.json', 'utf8').then(JSON.parse));
provideRuntimeConfigSource(AppConfig, ({ url, abortSignal }) =>
  fetch(new URL(url, 'https://www.example.com'), { signal: abortSignal }).then(response => response.json()),
);
```

What the server loads is not sent to the browser: the browser loads the deployed config itself, so a
prerendered page never carries build-time values into the running app.

## API Reference

### `defineRuntimeConfig<T>(options): InjectionToken<RuntimeConfig<T>>`

| Option | Type | Description |
| --- | --- | --- |
| `url` | `string` | Where the config is served; default `'/environment.json'` |
| `normalize` | `(raw: unknown) => T` | Turns the parsed JSON into the config |

A response other than 2xx fails the load with `Could not load <url> (<status>)`.

### `RuntimeConfigSource`

`(context: { url: string; abortSignal: AbortSignal }) => unknown` — returns the raw config as a value, a
`Promise` or an `Observable` (its first value). Runs in an injection context. A source that throws, rejects,
errors or completes without a value fails the load. The default fetches `url` and parses the JSON.

### `RuntimeConfig<T>`

| Member | Type | Description |
| --- | --- | --- |
| `value` | `Signal<T \| undefined>` | The config, `undefined` until loaded or when loading failed |
| `loaded` | `Signal<boolean>` | Whether the config is there |
| `error` | `Signal<unknown>` | Why loading failed, or `null` |
| `value$` | `Observable<T>` | The config once loaded, replayed; errors when loading failed |

### `provideRuntimeConfig(token): EnvironmentProviders`

An app initializer that waits for `value$`.

### `provideRuntimeConfigSource(token, source): EnvironmentProviders`

Loads the config of `token` from `source` instead of fetching its `url`, e.g. in `app.config.server.ts`.
`token` must be one made by `defineRuntimeConfig()`.

## Notes

The config is loaded with Angular's `rxResource`, which is experimental in Angular 21 and stable
since Angular 22. It stays behind this API: the members above do not change when `rxResource` does.

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE) © Telperion Technology
