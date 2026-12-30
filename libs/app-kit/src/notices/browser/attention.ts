import { combineLatest, distinctUntilChanged, fromEvent, map, merge, type Observable, startWith } from 'rxjs';

/**
 * Whether somebody is busy with an element: the pointer is over it, a finger is on it, or the keyboard's focus is in it.
 * A focus that a mouse press left behind does not count, or the element would keep it long after the pointer went.
 *
 * ```ts
 * notices.holdWhile(attention(list));
 * ```
 */
export function attention(element: Element): Observable<boolean> {
  const pointer$ = merge(
    // A finger enters when it touches and leaves when it lifts
    fromEvent(element, 'pointerenter').pipe(map(() => true)),
    fromEvent(element, 'pointerleave').pipe(map(() => false)),
    // Nothing leaves when what was under the pointer is removed, such as a row that was closed: the next place tells
    fromEvent(element.ownerDocument, 'pointerover').pipe(map(event => event.composedPath().includes(element))),
  );
  const focus$ = merge(
    fromEvent(element, 'focusin').pipe(map(() => element.querySelector(':focus-visible') !== null)),
    fromEvent<FocusEvent>(element, 'focusout').pipe(map(() => false)),
  );

  return combineLatest([pointer$.pipe(startWith(false)), focus$.pipe(startWith(false))]).pipe(
    map(signs => signs.some(Boolean)),
    distinctUntilChanged(),
  );
}
