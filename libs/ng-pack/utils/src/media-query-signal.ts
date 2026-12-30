import { computed, type Injector, type Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { mediaMatches } from '@telperion/dom-utils/style/media-matches';
import { currentValue } from '@telperion/rx-utils/current-value';
import { map, switchMap } from 'rxjs';

import { signalize } from './signalize';

/**
 * Options of {@link mediaQuerySignal}
 */
export interface MediaQuerySignalOptions {
  /** The answer where nothing can be asked, e.g. on the server; `false` by default */
  fallback?: boolean;
  /** Needed outside an injection context */
  injector?: Injector;
}

/**
 * Whether a media query matches, as a signal: right from the start, and after each change of it or of the query.
 *
 * For a template or code that does something else on a small screen or for a preference. Where only the look changes,
 * use `@media` in the CSS: it needs no script and is right in server-rendered HTML too.
 *
 * @example
 * ```ts
 * import { mediaQuerySignal } from '@telperion/ng-pack/utils';
 *
 * readonly wide = mediaQuerySignal('(min-width: 64rem)');
 * ```
 * ```html
 * @if (wide()) { <app-details [id]="id()" /> }
 * ```
 *
 * @param query The media query with its parentheses, or a signal of it
 * @param options What to answer on the server, and the injector outside an injection context
 */
export function mediaQuerySignal(query: string | Signal<string>, { fallback = false, injector }: MediaQuerySignalOptions = {}): Signal<boolean> {
  const asked = signalize(query);
  const heard = toSignal(
    toObservable(asked, { injector }).pipe(switchMap(media => mediaMatches(media, fallback).pipe(map(matches => ({ media, matches }))))),
    { injector },
  );

  // Until an answer to the current query is heard (that takes an effect), it is asked here
  return computed(() => {
    const media = asked();
    const latest = heard();

    return latest?.media === media ? latest.matches : currentValue(mediaMatches(media, fallback), fallback);
  });
}
