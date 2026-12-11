import { compact } from '@telperion/js-utils/object/compact';
import { seconds } from '@telperion/js-utils/time/seconds';
import {
  catchError,
  concat,
  concatMap,
  connect,
  defer,
  dematerialize,
  EMPTY,
  filter,
  from,
  map,
  materialize,
  merge,
  type Observable,
  type ObservableNotification,
  of,
  type OperatorFunction,
  type ReadableStreamLike,
  reduce,
  scan,
  startWith,
  switchMap,
  throwError,
  timer,
} from 'rxjs';
import { fromFetch } from 'rxjs/fetch';

import { EventStreamParser } from '../parser/event-stream-parser';
import type { ServerSentEvent } from '../parser/server-sent-event';

import type { SseClientOptions, SseConnectOptions, SseReconnectOptions } from './client-options';
import type { SseConnectionState, SseFoldStateOptions, SseStateOptions } from './connection-state';
import type { SseConnectionMessage, SseMessage } from './message';
import type { SseInterceptorFn, SseNextFn, SseRequest } from './request';
import { SseResponseError } from './response-error';
import { SseStream } from './stream';

/**
 * What one connection attempt ends with, a failure included
 */
type Attempt = SseConnectionMessage | { type: 'failed'; error: unknown };

/**
 * What carries over from one connection to the next
 */
interface Session {
  lastEventId: string | null;
  retry: number;
  failures: number;
}

/**
 * How a connection ended
 */
interface AttemptEnd extends Session {
  opened: boolean;
  failed: boolean;
  error?: unknown;
}

/**
 * Server-Sent Events over `fetch`, framework-agnostic. Unlike `EventSource` it sends any `fetch` options
 * (`Authorization` headers, POST bodies), reports why a connection failed, lets interceptors change every
 * connection attempt, and resumes with `Last-Event-ID` on reconnections it controls.
 *
 * Streams are cold: each subscription (or `for await` loop) opens its own connection, and unsubscribing
 * (or leaving the loop) aborts it.
 *
 * ```typescript
 * import { SseClient } from '@telperion/sse';
 *
 * const client = new SseClient({ interceptors: [auth] });
 *
 * client.events('/api/events').subscribe(event => console.log(event.type, event.data));
 *
 * for await (const event of client.events('/api/events')) console.log(event.data);
 * ```
 */
export class SseClient {
  /**
   * The reconnection time until the server sets one, as `EventSource` uses
   */
  static readonly DEFAULT_RETRY = seconds(3);

  /**
   * The longest default pause between failing attempts
   */
  static readonly MAX_DELAY = seconds(30);

  readonly #interceptors: SseInterceptorFn[];
  readonly #reconnect: SseReconnectOptions | false;

  constructor({ interceptors = [], reconnect = {} }: SseClientOptions = {}) {
    this.#interceptors = interceptors;
    this.#reconnect = reconnect;
  }

  /**
   * An event stream with its connection state: `open` for each accepted connection, its events, and
   * `reconnecting` between connections. It errors when a failure may not heal (see
   * {@link SseReconnectOptions.when}) or the failures in a row run out, and completes only when reconnecting
   * is off and the server ends the stream.
   *
   * @param url The stream's URL
   * @param options `fetch` options, `lastEventId` to resume after, and reconnection options
   */
  connect(url: string | URL, { lastEventId = null, reconnect, ...init }: SseConnectOptions = {}): SseStream<SseMessage> {
    const options = SseClient.#resolve(this.#reconnect, reconnect);

    return new SseStream(
      defer(() =>
        this.#session({ url: String(url), init, lastEventId }, options, {
          lastEventId,
          retry: options ? options.retry : SseClient.DEFAULT_RETRY,
          failures: 0,
        }),
      ),
    );
  }

  /**
   * The events of an event stream, over its reconnections. See {@link connect}.
   */
  events(url: string | URL, options?: SseConnectOptions): SseStream<ServerSentEvent> {
    return new SseStream(
      this.connect(url, options).pipe(
        filter((message): message is Extract<SseMessage, { type: 'event' }> => message.type === 'event'),
        map(message => message.event),
      ),
    );
  }

  /**
   * An event stream folded into its connection state: the status (`connecting`, `open`, `reconnecting` with its
   * delay and error, `closed`), the last event ID and the latest `keep` events. It starts with `connecting`, then
   * emits a new state on each message of {@link connect}. When that ends, it emits a last state with the status
   * `closed` (with the `error`, if it failed), then completes or errors as that does.
   *
   * To show the end in a view without handling the error, drop it after the `closed` state:
   * `client.state(url).pipe(catchError(() => EMPTY))`.
   *
   * ```typescript
   * client.state('/api/ticks', { keep: 5 }).subscribe(({ status, events }) => {
   *   console.log(status.type, events.map(event => event.data));
   * });
   * ```
   *
   * @param url The stream's URL
   * @param options The options of {@link connect}, and `keep`: how many of the latest events the state keeps
   */
  state(url: string | URL, { keep, ...options }: SseStateOptions = {}): SseStream<SseConnectionState> {
    return new SseStream(this.connect(url, options).pipe(SseClient.foldState({ keep, lastEventId: options.lastEventId })));
  }

  /**
   * Folds the messages of {@link connect} into a connection state, starting with `connecting`: the operator of
   * {@link state}, for a stream already at hand (e.g. one shared with `share()`). Its last state is `closed`, as
   * with {@link state}.
   *
   * ```typescript
   * const messages = client.connect('/api/ticks').pipe(share());
   * const state = messages.pipe(SseClient.foldState({ keep: 5 }));
   * ```
   */
  static foldState({ keep = 0, lastEventId = null }: SseFoldStateOptions = {}): OperatorFunction<SseMessage, SseConnectionState> {
    const initial: SseConnectionState = { status: { type: 'connecting' }, lastEventId, events: [] };

    return source =>
      source.pipe(
        materialize(),
        scan(({ state }, notification) => SseClient.#settle(state, notification, keep), { state: initial, notifications: [] as ObservableNotification<SseConnectionState>[] }),
        concatMap(({ notifications }) => notifications),
        dematerialize(),
        startWith(initial),
      );
  }

  /**
   * One connection, then the next one from where it ended
   */
  #session(request: SseRequest, reconnect: Required<SseReconnectOptions> | false, session: Session): Observable<SseMessage> {
    return this.#attempt({ ...request, lastEventId: session.lastEventId }).pipe(
      connect(attempt =>
        merge(
          attempt.pipe(filter(SseClient.#forwarded)),
          attempt.pipe(
            reduce(SseClient.#end, { ...session, opened: false, failed: false }),
            switchMap(end => this.#next(request, reconnect, end)),
          ),
        ),
      ),
    );
  }

  /**
   * What follows a connection: the next one after a pause, the end of the stream, or its error
   */
  #next(request: SseRequest, reconnect: Required<SseReconnectOptions> | false, end: AttemptEnd): Observable<SseMessage> {
    if (reconnect === false) return end.failed ? throwError(() => end.error) : EMPTY;

    const failures = end.failed ? (end.opened ? 1 : end.failures + 1) : 0;

    if (end.failed && (!reconnect.when(end.error) || failures > reconnect.count)) return throwError(() => end.error);

    const delay = reconnect.delay(failures, end.retry);

    return concat(
      of<SseMessage>(end.failed ? { type: 'reconnecting', delay, error: end.error } : { type: 'reconnecting', delay }),
      timer(delay).pipe(switchMap(() => this.#session(request, reconnect, { lastEventId: end.lastEventId, retry: end.retry, failures }))),
    );
  }

  /**
   * One connection attempt through the interceptors; its failure becomes its last message
   */
  #attempt(request: SseRequest): Observable<Attempt> {
    return defer(() =>
      this.#interceptors.reduceRight<SseNextFn>((next, interceptor) => req => interceptor(req, next), SseClient.#open)(request),
    ).pipe(catchError((error: unknown) => of<Attempt>({ type: 'failed', error })));
  }

  /**
   * Sends the request; `accept: text/event-stream` and `cache: no-store` unless given
   */
  static #open(request: SseRequest): Observable<SseConnectionMessage> {
    return fromFetch(request.url, {
      cache: 'no-store',
      ...request.init,
      headers: {
        accept: 'text/event-stream',
        ...Object.fromEntries(new Headers(request.init.headers)),
        ...(request.lastEventId ? { 'last-event-id': request.lastEventId } : {}),
      },
      selector: response => SseClient.#read(response, request.lastEventId ?? ''),
    });
  }

  /**
   * `open` and the body of an event stream response; the error of any other
   */
  static #read(response: Response, lastEventId: string): Observable<SseConnectionMessage> {
    return SseClient.#isEventStream(response) && response.body
      ? concat(
          of<SseConnectionMessage>({ type: 'open', response }),
          // RxJS reads the stream with `getReader()`: Safari cannot iterate a ReadableStream
          from(response.body.pipeThrough(new TextDecoderStream()) as ReadableStreamLike<string>).pipe(EventStreamParser.parse(lastEventId)),
        )
      : throwError(() => new SseResponseError(response));
  }

  static #isEventStream(response: Response): boolean {
    return response.ok && response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'text/event-stream';
  }

  static #forwarded(message: Attempt): message is Extract<SseMessage, { type: 'open' | 'event' }> {
    return message.type === 'open' || message.type === 'event';
  }

  static #end(end: AttemptEnd, message: Attempt): AttemptEnd {
    switch (message.type) {
      case 'open':
        return { ...end, opened: true };
      case 'event':
        return { ...end, lastEventId: message.event.id };
      case 'id':
        return { ...end, lastEventId: message.id };
      case 'retry':
        return { ...end, retry: message.retry };
      case 'failed':
        return { ...end, failed: true, error: message.error };
    }
  }

  /**
   * The next connection state on each kind of message
   */
  static readonly #folds: {
    [K in SseMessage['type']]: (state: SseConnectionState, message: Extract<SseMessage, { type: K }>, keep: number) => SseConnectionState;
  } = {
    open: (state, status) => ({ ...state, status }),
    reconnecting: (state, status) => ({ ...state, status }),
    event: (state, { event }, keep) => ({ ...state, lastEventId: event.id, events: [event, ...state.events].slice(0, keep) }),
  };

  static #fold(state: SseConnectionState, message: SseMessage, keep: number): SseConnectionState {
    return (SseClient.#folds[message.type] as (state: SseConnectionState, message: SseMessage, keep: number) => SseConnectionState)(state, message, keep);
  }

  /**
   * The state after a notification of the messages, and what the folded stream emits for it: the new state, then
   * the end of the messages (completion or error) as it is, with the status `closed` before it
   */
  static #settle(
    state: SseConnectionState,
    notification: ObservableNotification<SseMessage>,
    keep: number,
  ): { state: SseConnectionState; notifications: ObservableNotification<SseConnectionState>[] } {
    const next = notification.kind === 'N'
      ? SseClient.#fold(state, notification.value, keep)
      : { ...state, status: { type: 'closed' as const, ...compact({ error: notification.kind === 'E' ? notification.error : undefined }) } };
    const end = notification.kind === 'N' ? [] : [notification];

    return { state: next, notifications: [{ kind: 'N', value: next }, ...end] };
  }

  /**
   * The stream's reconnection options: its own over the client's, over the defaults
   */
  static #resolve(client: SseReconnectOptions | false, own: SseReconnectOptions | false | undefined): Required<SseReconnectOptions> | false {
    const options = own === undefined ? client : own === false || client === false ? own : { ...compact(client), ...compact(own) };

    return options === false ? false : { ...SseClient.#defaults, ...compact(options) };
  }

  /**
   * A getter, not a static field: some compilers (e.g. Angular's) lower static fields to code that runs before
   * the class name is bound
   */
  static get #defaults(): Required<SseReconnectOptions> {
    return {
      retry: SseClient.DEFAULT_RETRY,
      count: Infinity,
      delay: (failures, retry) => (failures === 0 ? retry : Math.min(retry * 2 ** (failures - 1), SseClient.MAX_DELAY)),
      when: error => !(error instanceof SseResponseError),
    };
  }
}
