import { defer, EMPTY, filter, fromEvent, merge, type Observable } from 'rxjs';

/**
 * Emits when the page may have missed something: it became visible, or came back from the back/forward cache, whose
 * pages get no `storage` events. Never where there is no document (a worker, Node, React Native).
 */
export const awake$: Observable<unknown> = defer(() => {
  const page = (globalThis as { document?: Document }).document;

  return page?.defaultView
    ? merge(
      fromEvent(page.defaultView, 'pageshow'),
      fromEvent(page, 'visibilitychange').pipe(filter(() => page.visibilityState === 'visible')),
    )
    : EMPTY;
});
