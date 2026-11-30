import {
  catchError,
  type Connectable,
  connectable,
  EMPTY,
  filter,
  firstValueFrom,
  from,
  ignoreElements,
  last,
  lastValueFrom,
  map,
  merge,
  mergeMap,
  type Observable,
  type OperatorFunction,
  type ReadableStreamLike,
  ReplaySubject,
  scan,
  shareReplay,
  startWith,
  takeWhile,
  throwError,
  timer,
  withLatestFrom,
} from 'rxjs';

import type { ServerSentEvent } from './server-sent-event';

/**
 * Options of {@link EventStream.open}: `fetch` options, and which events to leave out
 */
export interface EventStreamOptions extends Omit<RequestInit, 'signal'> {
  /**
   * Leaves events out of {@link EventStream.events$} and {@link EventStream.next}, e.g. keep-alive events
   *
   * @default keeps every event
   */
  ignore?: (event: ServerSentEvent) => boolean;
}

/**
 * Reads a `text/event-stream` response as its events arrive, for end-to-end tests of live APIs.
 * Unlike `EventSource`, it can send headers (e.g. `Authorization`) and other `fetch` options, and it does not reconnect.
 *
 * Waiting does not depend on a test framework: {@link next} resolves as soon as the events have arrived,
 * and rejects on timeout or when the stream ends first.
 *
 * Requires `rxjs` in your project, and the global `fetch` and web streams (Node.js 20 or later).
 *
 * ```typescript
 * import { EventStream } from '@telperion/node-utils/testing/http';
 *
 * const stream = await EventStream.open(`${api}/events`, {
 *   headers: { authorization: `Bearer ${token}` },
 *   ignore: event => event.type === 'ping',
 * });
 *
 * expect(stream.response.status).toBe(200);
 * await createItem();
 * expect((await stream.next(1))[0].type).toBe('item.created');
 * await stream.close();
 * ```
 */
export class EventStream {
  /**
   * Every event of the stream (except ignored ones) from the start, then each new one as it arrives
   */
  readonly events$: Observable<ServerSentEvent>;

  readonly #events: Connectable<ServerSentEvent>;

  private constructor(
    readonly response: Response,
    private readonly abort: AbortController,
    ignore: (event: ServerSentEvent) => boolean,
  ) {
    this.#events = connectable(
      response.body
        ? from(response.body.pipeThrough(new TextDecoderStream()) as ReadableStreamLike<string>).pipe(
            EventStream.#blocks(),
            mergeMap(EventStream.#parse),
            filter(event => !ignore(event)),
            catchError((error: unknown) => (abort.signal.aborted ? EMPTY : throwError(() => error))),
          )
        : EMPTY,
      { connector: () => new ReplaySubject<ServerSentEvent>(), resetOnDisconnect: false },
    );
    this.events$ = this.#events;
    this.#events.connect();
  }

  /**
   * Sends the request and starts reading the events. Check `response.status` before waiting for events.
   *
   * @param url The stream's URL
   * @param options `fetch` options (`accept: text/event-stream` is added unless given), and `ignore`
   */
  static open(url: string | URL, { ignore = () => false, headers, ...init }: EventStreamOptions = {}): Promise<EventStream> {
    const abort = new AbortController();

    return fetch(url, {
      ...init,
      headers: { accept: 'text/event-stream', ...Object.fromEntries(new Headers(headers)) },
      signal: abort.signal,
    }).then(response => new EventStream(response, abort, ignore));
  }

  /**
   * The first `count` events of the stream, once they have arrived
   *
   * @param count How many events to wait for, counted from the start of the stream
   * @param timeout Milliseconds to wait
   * @throws {Error} When the time is up or the stream ends before `count` events arrived
   */
  next(count: number, timeout = 15_000): Promise<ServerSentEvent[]> {
    const received = this.#events.pipe(
      scan((events: ServerSentEvent[], event) => [...events, event], []),
      startWith([]),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    return firstValueFrom(
      merge(
        received.pipe(
          takeWhile(events => events.length < count, true),
          last(),
          mergeMap(events =>
            events.length >= count ? [events.slice(0, count)] : throwError(() => new Error(`The stream ended after ${events.length} of ${count} events`)),
          ),
        ),
        timer(timeout).pipe(
          withLatestFrom(received),
          mergeMap(([, events]) => throwError(() => new Error(`Got ${events.length} of ${count} events in ${timeout} ms`))),
        ),
      ),
    );
  }

  /**
   * Aborts the request; resolves once reading has stopped
   */
  close(): Promise<void> {
    this.abort.abort();

    return lastValueFrom(this.#events.pipe(ignoreElements(), map(() => undefined)), { defaultValue: undefined }).catch(() => undefined);
  }

  /**
   * Splits decoded text into event blocks, which end with a blank line; any line ending is accepted
   */
  static #blocks(): OperatorFunction<string, string> {
    return source =>
      source.pipe(
        scan(
          ({ rest }, chunk) => {
            const text = rest + chunk;
            // A trailing CR may be the first half of a CRLF: keep it for the next chunk
            const end = text.endsWith('\r') ? text.length - 1 : text.length;
            const blocks = text.slice(0, end).replace(/\r\n?/g, '\n').split('\n\n');

            return { rest: (blocks.pop() ?? '') + text.slice(end), blocks };
          },
          { rest: '', blocks: [] as string[] },
        ),
        mergeMap(({ blocks }) => blocks),
      );
  }

  /**
   * Reads an event block; gives nothing for blocks without `data`, such as comments (`: keep-alive`)
   */
  static #parse(block: string): ServerSentEvent[] {
    const fields = block
      .split('\n')
      .filter(line => line !== '' && !line.startsWith(':'))
      .map(line => (line.includes(':') ? [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).replace(/^ /, '')] : [line, '']));
    const values = (name: string) => fields.filter(([field]) => field === name).map(([, value]) => value);
    const data = values('data');

    return data.length === 0 ? [] : [{ id: values('id').at(-1) ?? null, type: values('event').at(-1) || 'message', data: data.join('\n') }];
  }
}
