import { computed, inject, InjectionToken, Injector, runInInjectionContext } from '@angular/core';
import { rxResource, toObservable } from '@angular/core/rxjs-interop';
import { promisify } from '@telperion/js-utils/promise/promisify';
import { shareLast } from '@telperion/rx-utils/operators/share-last';
import { defer, filter, from, isObservable, map, type Observable, take } from 'rxjs';

import type { RuntimeConfig, RuntimeConfigOptions, RuntimeConfigSource, RuntimeConfigSourceContext } from './runtime-config.types';

/**
 * Makes the tokens of `defineRuntimeConfig()` and keeps, for each, the token of its source.
 *
 * A config token is a plain `InjectionToken<RuntimeConfig<T>>`, so `inject()` infers its type. Where its
 * raw config comes from is a second token, provided in root with a `fetch` of the URL;
 * `provideRuntimeConfigSource()` replaces it (e.g. on the server, where a relative URL has no page origin).
 */
export class RuntimeConfigTokens {
  /** The source token of every config token */
  static readonly #sources = new WeakMap<InjectionToken<RuntimeConfig<unknown>>, InjectionToken<RuntimeConfigSource>>();

  /**
   * Makes a config token, provided in root, that loads its config the first time it is injected.
   *
   * @param options Where the config is served and how it becomes the app's config
   */
  static create<T>(options: RuntimeConfigOptions<T>): InjectionToken<RuntimeConfig<T>> {
    const { url = '/environment.json', normalize } = options;
    const source = new InjectionToken<RuntimeConfigSource>(`RuntimeConfigSource ${url}`, {
      providedIn: 'root',
      factory: () => RuntimeConfigTokens.#fetchJson,
    });
    const token = new InjectionToken<RuntimeConfig<T>>(`RuntimeConfig ${url}`, {
      providedIn: 'root',
      factory: () => RuntimeConfigTokens.#load(inject(source), url, normalize),
    });

    RuntimeConfigTokens.#sources.set(token, source);

    return token;
  }

  /**
   * The source token of a config token made by {@link RuntimeConfigTokens.create}.
   *
   * @param token A token made by `defineRuntimeConfig()`
   */
  static sourceOf(token: InjectionToken<RuntimeConfig<unknown>>): InjectionToken<RuntimeConfigSource> {
    return RuntimeConfigTokens.#sources.get(token)!;
  }

  /** Loads the raw config from `source` once and exposes it, normalized, as signals and an Observable. */
  static #load<T>(source: RuntimeConfigSource, url: string, normalize: (raw: unknown) => T): RuntimeConfig<T> {
    const injector = inject(Injector);
    const config = rxResource({
      stream: ({ abortSignal }) =>
        RuntimeConfigTokens.#observe(() => runInInjectionContext(injector, () => source({ url, abortSignal }))).pipe(
          take(1),
          map(normalize),
        ),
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
  }

  /**
   * Lifts what a source returns (a value, a Promise or an Observable) into one Observable, so every
   * source runs through the same pipeline. A source that throws becomes an erroring Observable.
   */
  static #observe(read: () => unknown): Observable<unknown> {
    return defer(() => {
      const raw = read();

      return isObservable(raw) ? raw : from(promisify(raw));
    });
  }

  /** The default source: `fetch` of the URL, parsed as JSON; a response other than 2xx fails the load. */
  static async #fetchJson({ url, abortSignal }: RuntimeConfigSourceContext): Promise<unknown> {
    const response = await fetch(url, { signal: abortSignal });

    if (!response.ok) {
      throw new Error(`Could not load ${url} (${response.status})`);
    }

    return response.json();
  }
}
