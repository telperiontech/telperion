import { SerialQueue } from '@telperion/rx-utils/serial-queue';
import pg from 'pg';
import {
  concat,
  defer,
  filter,
  finalize,
  from,
  fromEvent,
  map,
  merge,
  mergeMap,
  type Observable,
  type ObservableInput,
  of,
  retry,
  shareReplay,
  switchMap,
  throwError,
} from 'rxjs';

import { ConnectionEndedError } from './connection-ended-error';
import type { PgStatement } from './pg-statement';

/**
 * Opens a new, dedicated connection for {@link PgNotifications}
 */
export type PgConnect = () => Promise<pg.Client>;

/**
 * An open connection and the statements that wait for it: Postgres runs one at a time, and `pg` 9 refuses a query
 * sent beside another one
 */
interface Connection {
  readonly client: pg.Client;
  readonly statements: SerialQueue;
}

/**
 * Postgres `LISTEN` as observables, over one dedicated connection
 *
 * - The connection is opened by the first subscriber of any channel and closed after the last one leaves.
 * - Each channel is listened to (`LISTEN`) while it has subscribers, and `UNLISTEN`ed after.
 * - `LISTEN` and `UNLISTEN` run one after another on the connection, never side by side.
 * - Every stream emits `null` first, once `LISTEN` is in place, then the payload of each notification.
 *   Read the current state on `null`: whatever was committed before it is in the database,
 *   and whatever is committed after it will be notified, so nothing is missed in between.
 * - Late subscribers of a channel get the last value again (`null` or the last payload), so they catch up too.
 * - A connection error (or the connection ending) errors every stream, so their subscribers can retry
 *   (e.g. with RxJS `retry`) and resume. The next subscriber opens a new connection.
 *
 * Postgres truncates channel names to 63 bytes; use shorter names, or notifications won't match the channel.
 * Notifications are delivered only after their transaction commits, and Postgres may fold identical ones together,
 * so treat a notification as "something changed, read on" rather than as the change itself.
 *
 * ```typescript
 * import { PgNotifications } from '@telperion/node-utils/pg';
 * import { exhaustMap, retry } from 'rxjs';
 *
 * const notifications = new PgNotifications(PgNotifications.connector(process.env.DATABASE_URL!));
 *
 * notifications.listen('orders').pipe(
 *   exhaustMap(() => readNewOrders()), // runs on `null` and after each notification
 *   retry({ delay: 1000 }),
 * );
 * ```
 *
 * Requires `pg` and `rxjs` in your project.
 */
export class PgNotifications {
  /**
   * @see ConnectionEndedError
   */
  static readonly ConnectionEndedError = ConnectionEndedError;

  /**
   * How long {@link liveQuery} waits by default before listening again after a failure, in ms
   */
  static readonly #RETRY_DELAY = 1000;

  readonly #connection$: Observable<Connection>;
  readonly #channels = new Map<string, Observable<string | null>>();

  /**
   * @param connect Opens a new, dedicated connection; not one from a pool, because `LISTEN` belongs to a session
   */
  constructor(connect: PgConnect) {
    this.#connection$ = defer(() => {
      const connecting = connect();

      return from(connecting).pipe(
        switchMap(client => merge(of({ client, statements: new SerialQueue() }), PgNotifications.#failures(client))),
        finalize(() => void connecting.then(client => client.end()).catch(() => undefined)),
      );
    }).pipe(shareReplay({ bufferSize: 1, refCount: true }));
  }

  /**
   * Creates a {@link PgConnect} that opens a new `pg.Client` with the connection string and connects it
   *
   * @param connectionString A `postgres://` URL
   * @param options Other options of `pg.Client`, e.g. `ssl`
   */
  static connector(connectionString: string, options: Omit<pg.ClientConfig, 'connectionString'> = {}): PgConnect {
    return () => {
      const client = new pg.Client({ ...options, connectionString });

      return client.connect().then(() => client);
    };
  }

  /**
   * Payloads of the channel's notifications (`''` for notifications without payload), after a first `null`
   * once `LISTEN` is in place. Subscribers of the same channel share one `LISTEN`.
   *
   * @param channel The channel name as given to `NOTIFY` / `pg_notify`; quoted, so it is case-sensitive
   */
  listen(channel: string): Observable<string | null> {
    return defer(() => this.#channels.get(channel) ?? this.#open(channel));
  }

  /**
   * The result of `read`, read again on every notification of the channel: a live view of what the channel's
   * notifiers change, e.g. a settings row that every instance of an app keeps in memory.
   *
   * - Reads once `LISTEN` is in place, then after each notification; a newer notification cancels a read in flight.
   * - When the connection fails it listens and reads again after `retryDelay`, so a restart of the database
   *   only delays updates.
   * - Subscribers share one read per notification and get the last result at once. Unsubscribing the last one
   *   stops listening.
   *
   * ```typescript
   * const settings$ = notifications.liveQuery('settings', () => settings.findOneBy({ id: 1 }));
   *
   * // where settings are saved, in the saving transaction:
   * const { text, values } = PgNotifications.notification('settings');
   * await manager.query(text, values);
   * ```
   *
   * @param channel The channel name, as for {@link listen}
   * @param read Reads the current state; gets the notification's payload (`null` for the first read)
   */
  liveQuery<T>(channel: string, read: (payload: string | null) => ObservableInput<T>, options: PgNotifications.LiveQueryOptions = {}): Observable<T> {
    return this.listen(channel).pipe(
      switchMap(payload => read(payload)),
      retry({ delay: options.retryDelay ?? PgNotifications.#RETRY_DELAY }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
  }

  /**
   * The statement that notifies a channel (`pg_notify`). Run it in the transaction that makes the change: Postgres
   * delivers the notification once the transaction commits, and not at all when it rolls back.
   *
   * @param channel The channel name, as for {@link listen}
   * @param payload Passed to `read` of {@link liveQuery} and emitted by {@link listen}
   */
  static notification(channel: string, payload = ''): PgStatement {
    return { text: 'SELECT pg_notify($1, $2)', values: [channel, payload] };
  }

  /**
   * Creates the shared stream of a channel, which removes itself when it has no subscribers left
   */
  #open(channel: string): Observable<string | null> {
    const quoted = PgNotifications.#quote(channel);
    const shared = this.#connection$.pipe(
      switchMap(({ client, statements }) =>
        concat(
          PgNotifications.#run(client, statements, `LISTEN ${quoted}`).pipe(map(() => null)),
          fromEvent<pg.Notification>(client, 'notification').pipe(
            filter(notification => notification.channel === channel),
            map(notification => notification.payload ?? ''),
          ),
        ).pipe(finalize(() => PgNotifications.#run(client, statements, `UNLISTEN ${quoted}`).subscribe({ error: () => undefined }))),
      ),
      finalize(() => this.#channels.delete(channel)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    this.#channels.set(channel, shared);

    return shared;
  }

  /**
   * Runs a statement once the earlier ones of the connection have ended. Unsubscribing does not cut it off, as the
   * server runs it to its end anyway: the next one still waits for it.
   */
  static #run(client: pg.Client, statements: SerialQueue, statement: string): Observable<unknown> {
    return defer(() => statements.run(() => client.query(statement)).pipe(shareReplay(1)));
  }

  /**
   * Errors when the client emits an error or its connection ends; never emits a value
   */
  static #failures(client: pg.Client): Observable<never> {
    return merge(
      fromEvent(client, 'error').pipe(mergeMap(error => throwError(() => error))),
      fromEvent(client, 'end').pipe(mergeMap(() => throwError(() => new ConnectionEndedError()))),
    );
  }

  /**
   * Quotes a channel name as an SQL identifier
   */
  static #quote(identifier: string): string {
    return `"${identifier.replaceAll('"', '""')}"`;
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the options type belongs to PgNotifications
export namespace PgNotifications {
  /**
   * Options of {@link PgNotifications.liveQuery}
   */
  export interface LiveQueryOptions {
    /**
     * How long to wait before listening and reading again after the connection or a read failed, in ms
     *
     * @default 1000
     */
    readonly retryDelay?: number;
  }
}
