# @telperion/ng-pack/runtime-config

The deployed config of an app (e.g. `/environment.json`, written at deploy time) as signals and an `Observable`.

## Features

- 📦 **One token per config** — `defineRuntimeConfig()` returns an injection token provided in root; the config loads the first time it is injected
- 🚦 **Signals** — `value`, `loaded`, `error`
- ⏳ **`value$`** — the config once loaded, replayed; interceptors and guards can wait for it
- 🧹 **Your normalization** — `normalize` turns the raw JSON into the app's config (defaults, trimming, allowed values); the library checks no shape
- 🛑 **Optional start gate** — `provideRuntimeConfig()` holds the app's start until the config is loaded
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

## API Reference

### `defineRuntimeConfig<T>(options): InjectionToken<RuntimeConfig<T>>`

| Option | Type | Description |
| --- | --- | --- |
| `url` | `string` | Where the config is served; default `'/environment.json'` |
| `normalize` | `(raw: unknown) => T` | Turns the parsed JSON into the config |

A response other than 2xx fails the load with `Could not load <url> (<status>)`.

### `RuntimeConfig<T>`

| Member | Type | Description |
| --- | --- | --- |
| `value` | `Signal<T \| undefined>` | The config, `undefined` until loaded or when loading failed |
| `loaded` | `Signal<boolean>` | Whether the config is there |
| `error` | `Signal<unknown>` | Why loading failed, or `null` |
| `value$` | `Observable<T>` | The config once loaded, replayed; errors when loading failed |

### `provideRuntimeConfig(token): EnvironmentProviders`

An app initializer that waits for `value$`.

## Notes

The config is loaded with Angular's `resource`, which is still experimental in Angular 21. It stays
behind this API: the members above do not change when `resource` does.

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE) © Telperion Technology
