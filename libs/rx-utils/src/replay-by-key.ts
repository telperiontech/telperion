import { defer, EMPTY, merge, type Observable, ReplaySubject, Subject, type Subscription, tap } from 'rxjs';

/**
 * Options of {@link replayByKey}
 */
export interface ReplayByKeyOptions<T, K> {
  /**
   * The key a value belongs to, e.g. `signal => signal.fromUserId`
   */
  key: (value: T) => K;

  /**
   * How many values to keep per key
   */
  bufferSize: number;

  /**
   * Keys whose buffer is done: it completes for its subscribers and is dropped.
   * A later value or subscription of the key starts a new, empty buffer.
   */
  removals?: Observable<K>;
}

/**
 * The buffers of {@link replayByKey}
 */
export interface ReplayByKey<T, K> {
  /**
   * The values of one key: the buffered ones first, then each new one
   *
   * The key's buffer starts with its first value or its first subscription, whichever comes first.
   * The buffer is looked up on subscription, so an Observable taken before the key's removal
   * reaches the new buffer when subscribed after it.
   */
  of(key: K): Observable<T>;

  /**
   * Subscribes to the source (and `removals`), like `connect()` of RxJS `connectable`; values before it are not seen
   *
   * Unsubscribing stops buffering. The source's completion or error completes or errors every buffer,
   * and every later subscription of `of()`.
   */
  connect(): Subscription;
}

/**
 * Splits a stream by key and replays the latest values of each key to its subscribers, like a
 * `ReplaySubject` per key. Useful for messages that can arrive before their consumer exists, e.g.
 * WebRTC signals of a peer whose connection is created later.
 *
 * ```ts
 * import { replayByKey } from '@telperion/rx-utils/replay-by-key';
 *
 * const signals = replayByKey(signal$, {
 *   key: signal => signal.fromUserId,
 *   bufferSize: 64,
 *   removals: participantLeft$,
 * });
 *
 * signals.connect();
 *
 * signals.of(participantId).subscribe(signal => peer.signal(signal));
 * ```
 *
 * @param source The stream to split
 * @param options How to key values, how many to keep, and when a key is done
 * @returns The buffers: `of(key)` and `connect()`
 */
export function replayByKey<T, K>(source: Observable<T>, options: ReplayByKeyOptions<T, K>): ReplayByKey<T, K> {
  return new KeyedReplay(source, options);
}

/**
 * The buffers behind {@link replayByKey}: one `ReplaySubject` per key, created on demand and dropped on removal
 */
class KeyedReplay<T, K> implements ReplayByKey<T, K> {
  readonly #buffers = new Map<K, readonly [buffer: ReplaySubject<T>, link: Subscription]>();
  /** Ends every buffer, current and later, the way the source ended */
  readonly #ended = new Subject<never>();

  constructor(
    private readonly source: Observable<T>,
    private readonly options: ReplayByKeyOptions<T, K>,
  ) {}

  of(key: K): Observable<T> {
    return defer(() => this.#buffer(key));
  }

  connect(): Subscription {
    const { key, removals = EMPTY } = this.options;

    return merge(
      this.source.pipe(
        tap({
          next: value => this.#buffer(key(value)).next(value),
          error: (error: unknown) => this.#ended.error(error),
          complete: () => this.#ended.complete(),
        }),
      ),
      removals.pipe(tap(removed => this.#remove(removed))),
    ).subscribe({ error: () => undefined });
  }

  /**
   * The key's buffer, created when missing
   */
  #buffer(key: K): ReplaySubject<T> {
    return (this.#buffers.get(key) ?? this.#create(key))[0];
  }

  /**
   * A new buffer for the key, linked to the end of the source (and ended at once when the source has ended)
   */
  #create(key: K): readonly [ReplaySubject<T>, Subscription] {
    const buffer = new ReplaySubject<T>(this.options.bufferSize);
    const entry = [buffer, this.#ended.subscribe(buffer)] as const;

    this.#buffers.set(key, entry);

    return entry;
  }

  /**
   * Completes the key's buffer and drops it
   */
  #remove(key: K): void {
    const [buffer, link] = this.#buffers.get(key) ?? [];

    link?.unsubscribe();
    buffer?.complete();
    this.#buffers.delete(key);
  }
}
