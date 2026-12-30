import { defer, distinctUntilChanged, EMPTY, filter, fromEvent, ignoreElements, map, merge, NEVER, type Observable, switchMap, tap } from 'rxjs';

import type { DraftGroup } from '../draft-group.types';

/**
 * Keeps typed text from getting lost with the browser's tab, while it is subscribed to:
 *
 * - Closing or reloading the tab makes the browser ask, only while something would be lost: what a permanent store
 *   keeps is not. The browser words the question itself.
 * - When the page is hidden (another tab, another app, a locked phone), drafts are written to their store and those that
 *   save by themselves are saved. That is an extra chance, no guarantee: a phone may end a hidden page at any time.
 *
 * Emits nothing. Where there is no document (a server, a worker, React Native) it completes at once.
 *
 * ```ts
 * holdTab(drafts).subscribe();
 * ```
 */
export function holdTab({ entries$, flush }: Pick<DraftGroup, 'entries$' | 'flush'>): Observable<never> {
  return defer(() => {
    const page = (globalThis as { document?: Document }).document;
    const tab = page?.defaultView;

    return page && tab
      ? merge(
        entries$.pipe(
          map(entries => entries.some(({ unsaved, kept }) => unsaved && kept !== 'permanent')),
          distinctUntilChanged(),
          // Listened to only while there is something to lose: the listener can keep a page out of the back/forward cache
          switchMap(loses => (loses ? fromEvent<BeforeUnloadEvent>(tab, 'beforeunload') : NEVER)),
          tap(event => event.preventDefault()),
        ),
        fromEvent(page, 'visibilitychange').pipe(
          filter(() => page.visibilityState === 'hidden'),
          tap(flush),
        ),
      )
      : EMPTY;
  }).pipe(ignoreElements());
}
