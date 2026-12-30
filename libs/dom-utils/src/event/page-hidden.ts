import { defer, distinctUntilChanged, fromEvent, map, type Observable, of, startWith } from 'rxjs';

/**
 * Whether the page is hidden: another tab is in front, the window is minimized, the phone is locked. The current answer
 * on subscribe, then every change. A window that is only behind another one may still count as visible.
 *
 * Where there is no document (a server, a worker) it says `false` and ends.
 *
 * ```ts
 * import { pageHidden } from '@telperion/dom-utils/event/page-hidden';
 *
 * // A clock that only runs while somebody can see it
 * pageHidden().pipe(switchMap(hidden => (hidden ? EMPTY : timer(0, 1000)))).subscribe(drawClock);
 * ```
 */
export function pageHidden(): Observable<boolean> {
  return defer(() => {
    const page = (globalThis as { document?: Document }).document;

    return page
      ? fromEvent(page, 'visibilitychange').pipe(
        startWith(null),
        map(() => page.visibilityState === 'hidden'),
        distinctUntilChanged(),
      )
      : of(false);
  });
}
