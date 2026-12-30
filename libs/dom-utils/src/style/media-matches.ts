import { defer, distinctUntilChanged, fromEvent, map, type Observable, of, startWith } from 'rxjs';

/**
 * Whether a media query matches: the answer now, then each change of it, until unsubscribed.
 *
 * For code that does something else on a small screen or for a preference, such as loading less or drawing on a
 * canvas. Where only the look changes, use `@media` in the CSS.
 *
 * Where there is no `matchMedia` (a server, a worker) it says `fallback` and ends.
 *
 * ```ts
 * import { mediaMatches } from '@telperion/dom-utils/style/media-matches';
 *
 * mediaMatches('(min-width: 64rem)').subscribe(wide => (panel.hidden = !wide));
 * ```
 *
 * @param query The media query, with its parentheses
 * @param fallback The answer where nothing can be asked
 */
export function mediaMatches(query: string, fallback = false): Observable<boolean> {
  return defer(() => {
    const media = (globalThis as { matchMedia?: Window['matchMedia'] }).matchMedia?.(query);

    return media
      ? fromEvent(media, 'change').pipe(startWith(null), map(() => media.matches), distinctUntilChanged())
      : of(fallback);
  });
}
