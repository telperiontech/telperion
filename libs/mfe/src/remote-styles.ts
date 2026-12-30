import { concat, defer, finalize, forkJoin, fromEvent, ignoreElements, map, merge, type Observable, take } from 'rxjs';

import { MfeStylesError } from './errors';

/**
 * Runs `mounted$` with stylesheets in the page: subscribes to it once all of them are loaded, and removes them after it
 * is torn down. Fails with a {@link MfeStylesError} when one does not load.
 *
 * @param host The element they are for: they go into its shadow root when it is in one, else into the document's head
 */
export function withStyles<T>(host: HTMLElement, styles: readonly URL[], mounted$: Observable<T>): Observable<T> {
  return defer(() => {
    const root = host.getRootNode();
    const links = styles.map(url => createLink(host.ownerDocument, url));

    (root instanceof ShadowRoot ? root : host.ownerDocument.head).append(...links);

    return concat(forkJoin(links.map(loaded)).pipe(ignoreElements()), mounted$).pipe(
      // RxJS tears down what is subscribed later (`mounted$`) after a `finalize` that comes directly behind `concat`; an
      // operator between them owns both, and is torn down first
      map(state => state),
      finalize(() => links.forEach(link => link.remove())),
    );
  });
}

function createLink(document: Document, { href }: URL): HTMLLinkElement {
  // Asked for with CORS, as the remote's module is
  return Object.assign(document.createElement('link'), { rel: 'stylesheet', crossOrigin: 'anonymous', href });
}

function loaded(link: HTMLLinkElement): Observable<unknown> {
  const failed = fromEvent(link, 'error').pipe(
    map(() => {
      throw new MfeStylesError(link.href);
    }),
  );

  return merge(fromEvent(link, 'load'), failed).pipe(take(1));
}
