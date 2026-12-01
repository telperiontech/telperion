import {
  computed,
  type EnvironmentProviders,
  inject,
  InjectionToken,
  Injector,
  makeEnvironmentProviders,
  provideAppInitializer,
  resource,
} from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { shareLast } from '@telperion/rx-utils/operators/share-last';
import { filter, firstValueFrom, map, take } from 'rxjs';

import type { RuntimeConfig, RuntimeConfigOptions } from './runtime-config.types';

/**
 * Defines the deployed config of an app (e.g. `/environment.json`, written at deploy time) as an
 * injection token. The config is loaded the first time the token is injected, with Angular's
 * `resource`, and exposed as signals and as an `Observable`.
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
 * Add `provideRuntimeConfig(AppConfig)` to hold the app's start until the config is loaded.
 *
 * @param options Where the config is served and how it becomes the app's config
 * @returns A token, provided in root, of the {@link RuntimeConfig}
 */
export function defineRuntimeConfig<T>(options: RuntimeConfigOptions<T>): InjectionToken<RuntimeConfig<T>> {
  const { url = '/environment.json', normalize } = options;

  return new InjectionToken<RuntimeConfig<T>>(`RuntimeConfig ${url}`, {
    providedIn: 'root',
    factory: () => {
      const injector = inject(Injector);
      const config = resource({
        loader: async ({ abortSignal }) => {
          const response = await fetch(url, { signal: abortSignal });

          if (!response.ok) {
            throw new Error(`Could not load ${url} (${response.status})`);
          }

          return normalize(await response.json());
        },
      });
      const value = computed(() => (config.hasValue() ? config.value() : undefined));
      const error = computed(() => config.error() ?? null);
      const settled = computed(() => ({ value: value(), error: error(), loaded: config.hasValue() }));

      return {
        value,
        loaded: computed(() => config.hasValue()),
        error,
        value$: toObservable(settled, { injector }).pipe(
          filter(state => state.loaded || state.error !== null),
          take(1),
          map(state => {
            if (!state.loaded) throw state.error;

            return state.value as T;
          }),
          shareLast(),
        ),
      };
    },
  });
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
