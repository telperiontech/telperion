import { pageHidden } from '@telperion/dom-utils/event/page-hidden';
import { filter, fromEvent, ignoreElements, map, merge, NEVER, type Observable, startWith, tap, using, withLatestFrom } from 'rxjs';

import type { Notices } from '../notices.types';
import { attention } from './attention';
import { NoticeRows } from './notice-rows';
import { SpokenRegion } from './spoken-region';

/** Options of {@link noticeList} */
export interface NoticeListOptions {
  /**
   * The key that moves the focus to the list from anywhere on the page, as `KeyboardEvent.key` names it, e.g. `'F8'`
   *
   * @default none
   */
  focusKey?: string | null;
}

/**
 * What an element that draws notices does, besides drawing, while it is subscribed to:
 *
 * - Time stops while the pointer is over the list, the keyboard's focus is in it or the page is hidden.
 * - A screen reader reads each new notice: what the model `says`, or without that what the list shows.
 * - Escape closes the notice the focus is in. When that one goes, the focus moves to the next one, and after the last
 *   back to where it came from. It never moves to a notice by itself.
 * - `focusKey` moves the focus to the list.
 *
 * Give each row the id of its notice as `data-notice`, and keep the element on the page while the list is empty: a
 * screen reader reads only what is added to something it knows. Emits nothing.
 *
 * ```ts
 * // <ol aria-label="Notices"><li data-notice="1">Saved</li></ol>
 * noticeList(notices, list, { focusKey: 'F8' }).subscribe();
 * ```
 */
export function noticeList(
  { list$, spoken$, dismiss, holdWhile }: Pick<Notices<never, unknown>, 'list$' | 'spoken$' | 'dismiss' | 'holdWhile'>,
  element: HTMLElement,
  { focusKey = null }: NoticeListOptions = {},
): Observable<never> {
  const rows = new NoticeRows(element);
  const keys$ = (target: EventTarget, key: string) => fromEvent<KeyboardEvent>(target, 'keydown').pipe(
    filter(event => event.key === key && !event.defaultPrevented),
  );
  const closed$ = keys$(element, 'Escape').pipe(
    map(event => ({ event, id: rows.idAt(event.target as Element) })),
    filter(({ id }) => id !== null),
    tap(({ event, id }) => {
      event.preventDefault();
      dismiss(id!);
    }),
  );
  const called$ = (focusKey === null ? NEVER : keys$(element.ownerDocument, focusKey)).pipe(
    filter(() => !rows.none()),
    tap(event => {
      event.preventDefault();
      element.focus();
    }),
  );
  /** Where the focus was before it came into the list */
  const origin$ = fromEvent<FocusEvent>(element, 'focusin').pipe(
    map(({ relatedTarget }) => relatedTarget as HTMLElement | null),
    filter(from => !element.contains(from)),
    startWith(null),
  );
  // Before the row is gone from the page, when it can still be told where the focus is
  const inherited$ = list$.pipe(
    map(list => ({ focused: rows.focused(), staying: new Set(list.map(({ id }) => id)) })),
    filter((change): change is typeof change & { focused: number } => change.focused !== null && !change.staying.has(change.focused)),
    withLatestFrom(origin$),
    tap(([{ focused, staying }, origin]) => {
      const next = rows.heir(focused, staying) ?? (staying.size ? element : null);

      // An element that is removed with the focus may tell nobody, and the list would be held for good
      if (!next) rows.blur();
      (next ?? origin)?.focus();
    }),
  );

  return merge(
    using(() => holdWhile(attention(element)), () => NEVER),
    using(() => holdWhile(pageHidden()), () => NEVER),
    spoken$ ? SpokenRegion.read(spoken$, element) : using(() => attribute(element, 'aria-live', 'polite'), () => NEVER),
    using(() => attribute(element, 'tabindex', '-1'), () => NEVER),
    closed$,
    called$,
    inherited$,
  ).pipe(ignoreElements());
}

/** Gives the element an attribute it does not have, and takes it back */
function attribute(element: Element, name: string, value: string): { unsubscribe: () => void } {
  const missing = !element.hasAttribute(name);

  missing && element.setAttribute(name, value);

  return { unsubscribe: () => void (missing && element.removeAttribute(name)) };
}
