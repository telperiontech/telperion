import { Redis, type RedisOptions } from 'ioredis';
import {
  defer,
  delayWhen,
  filter,
  finalize,
  from,
  fromEvent,
  map,
  merge,
  mergeMap,
  type Observable,
  of,
  shareReplay,
  startWith,
  switchMap,
  take,
  throwError,
} from 'rxjs';

import { RedisConnectionClosedError } from './connection-closed-error';

/**
 * Opens a new Redis connection for {@link RedisPubSub}
 */
export type RedisConnect = () => Redis | Promise<Redis>;

/**
 * Redis pub/sub as observables: `SUBSCRIBE` over one dedicated connection, `PUBLISH` over another
 *
 * - The subscriber connection is opened by the first subscriber of any channel and closed after the last one leaves.
 * - Each channel is subscribed (`SUBSCRIBE`) while it has subscribers, and `UNSUBSCRIBE`d after.
 * - Every stream emits `null` first, once `SUBSCRIBE` is in place, then each message. Read the current state on
 *   `null`: whatever is published after it reaches the stream, so nothing is missed in between.
 * - Late subscribers of a channel get the last value again (`null` or the last message), so they catch up too.
 * - When the subscriber connection closes (an error, or the server going away), every stream errors with a
 *   {@link RedisConnectionClosedError}, so their subscribers can retry (e.g. with RxJS `retry`) and get a
 *   fresh `null` on a new connection. ioredis' own reconnect is not used for it, because messages published
 *   while it reconnects would be lost without notice.
 * - `publish` uses a second connection, opened on the first call and kept (with ioredis' reconnect) until {@link close}.
 *
 * Redis pub/sub is fire-and-forget: a message reaches only the subscribers connected when it is published.
 * Treat a message as "something changed, read on" unless losing one is fine.
 *
 * ```typescript
 * import { RedisPubSub } from '@telperion/node-utils/redis';
 * import { exhaustMap, retry } from 'rxjs';
 *
 * const pubSub = new RedisPubSub(RedisPubSub.connector(process.env.REDIS_URL!));
 *
 * pubSub.listen('huddle-events').pipe(
 *   filter(message => message !== null),
 *   map(message => JSON.parse(message)),
 *   retry({ delay: 1000 }),
 * );
 *
 * await pubSub.publish('huddle-events', JSON.stringify(event));
 * await pubSub.close(); // on shutdown
 * ```
 *
 * Requires `ioredis` and `rxjs` in your project.
 */
export class RedisPubSub {
  /**
   * @see RedisConnectionClosedError
   */
  static readonly ConnectionClosedError = RedisConnectionClosedError;

  readonly #subscriber$: Observable<Redis>;
  readonly #channels = new Map<string, Observable<string | null>>();
  #publisher: Promise<Redis> | undefined;

  /**
   * @param connect Opens a new connection; called for the subscriber connection (again after it closed)
   *   and once for the publisher connection
   */
  constructor(private readonly connect: RedisConnect) {
    this.#subscriber$ = defer(() => {
      const connecting = Promise.resolve(connect());

      return from(connecting).pipe(
        switchMap(client => merge(of(client), RedisPubSub.#failures(client))),
        finalize(() => void connecting.then(client => client.disconnect()).catch(() => undefined)),
      );
    }).pipe(shareReplay({ bufferSize: 1, refCount: true }));
  }

  /**
   * Creates a {@link RedisConnect} that opens an ioredis client with the URL and options
   *
   * @param url A `redis://` or `rediss://` URL
   * @param options Other ioredis options, e.g. `tls` or `password`
   */
  static connector(url: string, options: RedisOptions = {}): RedisConnect {
    return () => new Redis(url, options);
  }

  /**
   * Messages of the channel, after a first `null` once `SUBSCRIBE` is in place.
   * Subscribers of the same channel share one `SUBSCRIBE`.
   *
   * @param channel The channel name, as given to `PUBLISH`
   */
  listen(channel: string): Observable<string | null> {
    return defer(() => this.#channels.get(channel) ?? this.#open(channel));
  }

  /**
   * Publishes a message over the publisher connection
   *
   * @param channel The channel name
   * @param message The message
   * @returns How many clients received it
   */
  publish(channel: string, message: string): Promise<number> {
    this.#publisher ??= Promise.resolve(this.connect());

    return this.#publisher.then(client => client.publish(channel, message));
  }

  /**
   * Closes the publisher connection, if it was opened; a later `publish` opens a new one.
   * Subscriber connections close by themselves once their streams have no subscribers.
   */
  close(): Promise<void> {
    const publisher = this.#publisher;

    this.#publisher = undefined;

    return publisher ? publisher.then(client => client.quit()).then(() => undefined) : Promise.resolve();
  }

  /**
   * Creates the shared stream of a channel, which removes itself when it has no subscribers left
   */
  #open(channel: string): Observable<string | null> {
    const shared = this.#subscriber$.pipe(
      switchMap(client => RedisPubSub.#subscribe(client, channel)),
      finalize(() => this.#channels.delete(channel)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    this.#channels.set(channel, shared);

    return shared;
  }

  /**
   * `null` once the channel is subscribed, then its messages; unsubscribes when unsubscribed
   *
   * Messages are listened to before `SUBSCRIBE` is sent, and held back until its reply: ioredis may emit a
   * message from the same network packet before the reply's promise callbacks run.
   */
  static #subscribe(client: Redis, channel: string): Observable<string | null> {
    const subscribed = defer(() => client.subscribe(channel)).pipe(
      map(() => null),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    const messages = fromEvent(client, 'message', (from: string, message: string) => ({ from, message })).pipe(
      filter(({ from }) => from === channel),
      map(({ message }) => message),
    );

    return merge(subscribed, messages.pipe(delayWhen(() => subscribed))).pipe(
      finalize(() => void client.unsubscribe(channel).catch(() => undefined)),
    );
  }

  /**
   * Errors once the connection closes, with its last error as the cause; never emits a value
   *
   * Listening to `error` also keeps ioredis from reporting it as unhandled.
   */
  static #failures(client: Redis): Observable<never> {
    return fromEvent(client, 'error').pipe(
      startWith(undefined),
      switchMap(cause => merge(fromEvent(client, 'close'), fromEvent(client, 'end')).pipe(map(() => cause))),
      take(1),
      mergeMap(cause => throwError(() => new RedisConnectionClosedError(cause === undefined ? undefined : { cause }))),
    );
  }
}
