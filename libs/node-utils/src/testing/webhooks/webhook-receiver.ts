import { once } from 'node:events';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';

import {
  type Connectable,
  connectable,
  filter,
  firstValueFrom,
  from,
  fromEvent,
  map,
  merge,
  mergeMap,
  type Observable,
  ReplaySubject,
  scan,
  startWith,
  Subject,
  take,
  takeUntil,
  tap,
  throwError,
  timeout,
} from 'rxjs';

import { ReceivedWebhook } from './received-webhook';

/**
 * A webhook endpoint on this machine (`http://127.0.0.1:<port>/hook`) for the system under test to deliver to, in
 * end-to-end tests: it keeps every request, whatever its method and path, and answers 204, or the statuses queued
 * with {@link answer} first (to test retries).
 *
 * Waiting does not depend on a test framework and does not poll: {@link received} resolves as soon as the requests
 * have arrived, and rejects on timeout.
 *
 * The sender must be allowed to reach loopback addresses: one that refuses private addresses (see
 * `@telperion/node-utils/net`) needs that turned off for the test.
 *
 * ```typescript
 * import { WebhookReceiver } from '@telperion/node-utils/testing/webhooks';
 *
 * const receiver = await WebhookReceiver.listen<{ type: string }>();
 * const { secret } = await createWebhook({ url: receiver.url });
 *
 * receiver.answer(500); // the first delivery fails, the retry gets 204
 * await createOrder();
 *
 * const [failed, retried] = await receiver.received(2, { where: request => request.data.type === 'order.created' });
 *
 * expect(retried.verify(secret).id).toBe(failed.headers['webhook-id']);
 * await receiver.close();
 * ```
 *
 * Requires `rxjs` in your project.
 *
 * @typeParam T What the bodies hold, once parsed (`request.data`)
 */
export class WebhookReceiver<T = unknown> {
  /**
   * The status of an answer when none is queued, unless the options say otherwise
   */
  static readonly #STATUS = 204;

  /**
   * How long {@link received} waits, in ms, unless the call says otherwise
   */
  static readonly #TIMEOUT = 30_000;

  /**
   * Before the first request: nothing received, no status queued, nothing to answer
   */
  static readonly #START: WebhookReceiver.State<never> = { requests: [], statuses: [], answers: [] };

  /**
   * Where to deliver: `http://127.0.0.1:<port><path>`
   */
  readonly url: string;

  /**
   * Every request so far, in the order they arrived, again after each new one
   */
  readonly requests$: Observable<readonly ReceivedWebhook<T>[]>;

  readonly #server: Server;
  readonly #requests: Connectable<readonly ReceivedWebhook<T>[]>;
  readonly #queued = new Subject<number>();
  readonly #closed = new Subject<void>();

  private constructor(server: Server, { path = '/hook', status = WebhookReceiver.#STATUS }: WebhookReceiver.Options) {
    const arrivals = fromEvent(server, 'request', (request: IncomingMessage, response: ServerResponse) => ({ request, response })).pipe(
      mergeMap(({ request, response }) =>
        from(text(request)).pipe(map(body => WebhookReceiver.#arrived(new ReceivedWebhook<T>(request.method ?? '', request.url ?? '', request.headers, body), response, status))),
      ),
    );

    this.#server = server;
    this.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`;
    this.#requests = connectable(
      merge(arrivals, this.#queued.pipe(map(WebhookReceiver.#queue<T>))).pipe(
        scan((state: WebhookReceiver.State<T>, change) => change(state), WebhookReceiver.#START),
        tap(({ answers }) => answers.forEach(answer => answer.response.writeHead(answer.status).end())),
        map(state => state.requests),
        startWith([]),
        takeUntil(this.#closed),
      ),
      { connector: () => new ReplaySubject<readonly ReceivedWebhook<T>[]>(1), resetOnDisconnect: false },
    );
    this.requests$ = this.#requests;
    this.#requests.connect();
  }

  /**
   * Starts a receiver on a free port of `127.0.0.1`
   *
   * @param options The path of {@link url} and the default status
   */
  static listen<T = unknown>(options: WebhookReceiver.Options = {}): Promise<WebhookReceiver<T>> {
    const server = createServer().listen(0, '127.0.0.1');

    return once(server, 'listening').then(() => new WebhookReceiver<T>(server, options));
  }

  /**
   * Queues statuses for the next requests, first in first out; once the queue is empty, requests get the default
   * status again
   *
   * @param statuses One HTTP status per request to come, e.g. `500, 500` to fail the next two
   */
  answer(...statuses: number[]): void {
    statuses.forEach(status => this.#queued.next(status));
  }

  /**
   * The requests so far (those `where` keeps), as soon as there are at least `count` of them: `received(0)` answers
   * at once with what has arrived
   *
   * @param count How many requests to wait for, counted from the start
   * @param options Which requests count, and how long to wait
   * @throws {Error} When the time is up (`Got 1 of 2 webhooks in 30000 ms`), or the receiver closes first
   */
  received(count: number, { where = () => true, timeout: ms = WebhookReceiver.#TIMEOUT }: WebhookReceiver.ReceivedOptions<T> = {}): Promise<ReceivedWebhook<T>[]> {
    const kept = this.#requests.pipe(map(requests => requests.filter(where)));

    return firstValueFrom(
      kept.pipe(
        filter(requests => requests.length >= count),
        timeout({
          first: ms,
          with: () =>
            kept.pipe(
              take(1),
              mergeMap(requests => throwError(() => new Error(`Got ${requests.length} of ${count} webhooks in ${ms} ms`))),
            ),
        }),
      ),
    );
  }

  /**
   * Stops the receiver: closes its connections and its port; resolves once the server has closed
   */
  close(): Promise<void> {
    const closed = once(this.#server, 'close').then(() => undefined);

    this.#closed.next();
    this.#server.close();
    this.#server.closeAllConnections();

    return closed;
  }

  /**
   * The change a request makes: it is kept, and answered with the first queued status, or the default one
   */
  static #arrived<T>(request: ReceivedWebhook<T>, response: ServerResponse, fallback: number): WebhookReceiver.Change<T> {
    return ({ requests, statuses: [status = fallback, ...statuses] }) => ({ requests: [...requests, request], statuses, answers: [{ response, status }] });
  }

  /**
   * The change a queued status makes: it waits behind the ones queued before
   */
  static #queue<T>(status: number): WebhookReceiver.Change<T> {
    return ({ requests, statuses }) => ({ requests, statuses: [...statuses, status], answers: [] });
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the receiver's types belong to WebhookReceiver
export namespace WebhookReceiver {
  /**
   * Options of {@link WebhookReceiver.listen}
   */
  export interface Options {
    /**
     * The path of the receiver's URL; requests to other paths are kept and answered all the same
     *
     * @default '/hook'
     */
    readonly path?: string;

    /**
     * The status of an answer when none is queued
     *
     * @default 204
     */
    readonly status?: number;
  }

  /**
   * Options of {@link WebhookReceiver.received}
   */
  export interface ReceivedOptions<T> {
    /**
     * Which requests count, e.g. those of one event type
     *
     * @default every request
     */
    readonly where?: (request: ReceivedWebhook<T>) => boolean;

    /**
     * Milliseconds to wait
     *
     * @default 30000
     */
    readonly timeout?: number;
  }

  /**
   * What the receiver knows between requests
   */
  export interface State<T> {
    /** Every request so far, in the order they arrived */
    readonly requests: readonly ReceivedWebhook<T>[];
    /** Statuses for the next requests, first in first out */
    readonly statuses: readonly number[];
    /** The answers the last change asks for */
    readonly answers: readonly { readonly response: ServerResponse; readonly status: number }[];
  }

  /**
   * A change to the state: a request that arrived, or a status that was queued
   */
  export type Change<T> = (state: State<T>) => State<T>;
}
