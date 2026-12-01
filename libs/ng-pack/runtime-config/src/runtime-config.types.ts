import type { Signal } from '@angular/core';
import type { Observable } from 'rxjs';

/**
 * Options of `defineRuntimeConfig()`
 */
export interface RuntimeConfigOptions<T> {
  /**
   * Where the deployed config is served, fetched with `fetch` (not `HttpClient`, so interceptors that need the config don't wait for themselves)
   *
   * @default '/environment.json'
   */
  url?: string;

  /**
   * Turns the parsed JSON into the app's config: defaults, trimming, picking allowed values.
   * The library does not check the shape; the app decides what a missing or odd value becomes.
   */
  normalize: (raw: unknown) => T;
}

/**
 * The deployed config of an app, loaded once
 *
 * - `value` — the config, `undefined` until it is loaded (or when loading failed)
 * - `loaded` — whether the config is there
 * - `error` — why loading failed, or `null`
 * - `value$` — the config once it is loaded, replayed to every subscriber; errors when loading failed
 */
export interface RuntimeConfig<T> {
  readonly value: Signal<T | undefined>;
  readonly loaded: Signal<boolean>;
  readonly error: Signal<unknown>;
  readonly value$: Observable<T>;
}
