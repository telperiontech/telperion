import { type EnvironmentProviders, inject, InjectionToken, makeEnvironmentProviders, provideAppInitializer } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { RuntimeConfigTokens } from './runtime-config-tokens';
import type { RuntimeConfig, RuntimeConfigOptions, RuntimeConfigSource } from './runtime-config.types';

/**
 * Defines the deployed config of an app (e.g. `/environment.json`, written at deploy time) as an
 * injection token. The config is loaded the first time the token is injected, with Angular's
 * `rxResource`, and exposed as signals and as an `Observable`.
 *
 * ```ts
 * interface Env { apiBaseUrl: string; gaMeasurementId: string }
 *
 * export const AppConfig = defineRuntimeConfig<Env>({
 *   normalize: raw => {
 *     const env = (raw ?? {}) as Partial<Record<keyof Env, unknown>>;
 *
 *     return {
 *       apiBaseUrl: withoutTrailingSlash(String(env.apiBaseUrl ?? '')),
 *       gaMeasurementId: typeof env.gaMeasurementId === 'string' ? env.gaMeasurementId : '',
 *     };
 *   },
 * });
 *
 * // anywhere
 * readonly apiBaseUrl = computed(() => inject(AppConfig).value()?.apiBaseUrl ?? '');
 * ```
 *
 * Add `provideRuntimeConfig(AppConfig)` to hold the app's start until the config is loaded, and
 * `provideRuntimeConfigSource(AppConfig, …)` to load it from somewhere else than `url` (e.g. on the server).
 *
 * @param options Where the config is served and how it becomes the app's config
 * @returns A token, provided in root, of the {@link RuntimeConfig}
 */
export function defineRuntimeConfig<T>(options: RuntimeConfigOptions<T>): InjectionToken<RuntimeConfig<T>> {
  return RuntimeConfigTokens.create(options);
}

/**
 * Holds the app's start (an app initializer) until the config of `token` is loaded; the app does not
 * start when loading fails. Without it the config loads in the background and its users wait for
 * `value$` or read `value()`.
 *
 * ```ts
 * export const appConfig: ApplicationConfig = { providers: [provideRuntimeConfig(AppConfig)] };
 * ```
 *
 * @param token A token made by {@link defineRuntimeConfig}
 */
export function provideRuntimeConfig(token: InjectionToken<RuntimeConfig<unknown>>): EnvironmentProviders {
  return makeEnvironmentProviders([provideAppInitializer(() => firstValueFrom(inject(token).value$))]);
}

/**
 * Loads the config of `token` from `source` instead of fetching its `url`. The source returns the raw
 * config (it still goes through `normalize`) as a value, a Promise or an Observable, and runs in an
 * injection context.
 *
 * Its main use is server-side rendering and prerendering (Angular SSR/SSG): there is no page origin to
 * resolve `/environment.json` against, so the server config gives the values directly, reads a file or
 * fetches an absolute URL. The browser keeps fetching `url` at start.
 *
 * ```ts
 * // app.config.server.ts
 * const serverConfig: ApplicationConfig = {
 *   providers: [
 *     provideServerRendering(withRoutes(serverRoutes)),
 *     provideRuntimeConfigSource(AppConfig, () => ({ apiBaseUrl: 'https://api.example.com' })),
 *   ],
 * };
 * ```
 *
 * @param token A token made by {@link defineRuntimeConfig}
 * @param source Returns the raw config
 */
export function provideRuntimeConfigSource(token: InjectionToken<RuntimeConfig<unknown>>, source: RuntimeConfigSource): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: RuntimeConfigTokens.sourceOf(token), useValue: source }]);
}
