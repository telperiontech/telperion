import type { CDPEvents, CDPSession, Page, Protocol } from 'puppeteer-core';
import { filter, firstValueFrom, map, merge, NEVER, Observable, scan, shareReplay, startWith, switchMap, take, throwError, timeout, timer } from 'rxjs';

type Sent = Protocol.Network.RequestWillBeSentEvent;

/**
 * The requests sent and not answered yet, and the document the page shows (its `loaderId`)
 */
interface Requests {
  readonly document: string | null;
  readonly waiting: ReadonlyMap<string, Sent>;
}

/**
 * The requests of a page that wait for their answer, by the DevTools protocol
 *
 * - A request counts until its answer starts, so an open stream (server-sent events) does not. Puppeteer's
 *   `networkidle0` counts it until it ends, and never comes on such a page.
 * - Only requests of the document the page shows count: those of a page being left drop out when the next one
 *   commits. Puppeteer's `waitForNetworkIdle()` keeps counting the cross-origin ones a navigation cut off.
 */
export class PageRequests {
  /** How long it must be quiet to count as settled, as for `networkidle0`, in ms */
  static readonly #QUIET = 500;

  static readonly #TIMEOUT = 30_000;

  readonly #waiting$: Observable<readonly Sent[]>;

  private constructor(cdp: CDPSession) {
    const changes$ = merge(
      PageRequests.#events(cdp, 'Network.requestWillBeSent').pipe(map(sent => (state: Requests): Requests => ({ ...state, waiting: new Map(state.waiting).set(sent.requestId, sent) }))),
      merge(PageRequests.#events(cdp, 'Network.responseReceived'), PageRequests.#events(cdp, 'Network.loadingFinished'), PageRequests.#events(cdp, 'Network.loadingFailed')).pipe(
        map(({ requestId }) => (state: Requests): Requests => ({ ...state, waiting: new Map([...state.waiting].filter(([id]) => id !== requestId)) })),
      ),
      PageRequests.#events(cdp, 'Page.frameNavigated').pipe(
        filter(({ frame }) => !frame.parentId),
        map(({ frame }) => (state: Requests): Requests => ({ ...state, document: frame.loaderId })),
      ),
    );
    const nothing: Requests = { document: null, waiting: new Map() };

    this.#waiting$ = changes$.pipe(
      scan((state, change) => change(state), nothing),
      startWith(nothing),
      map(({ document, waiting }) => [...waiting.values()].filter(sent => sent.loaderId === document)),
      shareReplay(1),
    );
    // Counts from the start, so a wait that begins while a request is under way still sees it
    this.#waiting$.subscribe();
  }

  /**
   * Follows the requests of a page from now on
   */
  static async of(page: Page): Promise<PageRequests> {
    const cdp = await page.createCDPSession();
    const requests = new PageRequests(cdp);

    await Promise.all([cdp.send('Network.enable'), cdp.send('Page.enable')]);

    return requests;
  }

  /**
   * Resolves once no request has waited for its answer for half a second
   *
   * @param limit How long to wait for that, in ms
   * @throws Error that lists the requests still waiting
   */
  settled(limit = PageRequests.#TIMEOUT): Promise<void> {
    const stuck = () =>
      this.#waiting$.pipe(
        take(1),
        switchMap(waiting => throwError(() => new Error(`The page did not settle in ${limit} ms. Waiting for: ${waiting.map(({ request }) => `${request.method} ${request.url}`).join(', ') || 'half a second without a new request'}`))),
      );

    return firstValueFrom(
      this.#waiting$.pipe(
        switchMap(waiting => (waiting.length === 0 ? timer(PageRequests.#QUIET) : NEVER)),
        take(1),
        timeout({ first: limit, with: stuck }),
        map(() => undefined),
      ),
    );
  }

  static #events<K extends keyof CDPEvents>(cdp: CDPSession, event: K): Observable<CDPEvents[K]> {
    return new Observable(subscriber => {
      const next = (value: CDPEvents[K]) => subscriber.next(value);

      cdp.on(event, next);

      return () => cdp.off(event, next);
    });
  }
}
