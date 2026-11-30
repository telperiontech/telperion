import pg from 'pg';
import { concat, defer, filter, finalize, from, fromEvent, map, merge, mergeMap, type Observable, of, shareReplay, switchMap, throwError } from 'rxjs';

import { ConnectionEndedError } from './connection-ended-error';

/**
 * Opens a new, dedicated connection for {@link PgNotifications}
 */
export type PgConnect = () => Promise<pg.Client>;

/**
 * Postgres `LISTEN` as observables, over one dedicated connection
 *
 * - The connection is opened by the first subscriber of any channel and closed after the last one leaves.
 * - Each channel is listened to (`LISTEN`) while it has subscribers, and `UNLISTEN`ed after.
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

  readonly #client$: Observable<pg.Client>;
  readonly #channels = new Map<string, Observable<string | null>>();

  /**
   * @param connect Opens a new, dedicated connection; not one from a pool, because `LISTEN` belongs to a session
   */
  constructor(connect: PgConnect) {
    this.#client$ = defer(() => {
      const connecting = connect();

      return from(connecting).pipe(
        switchMap(client => merge(of(client), PgNotifications.#failures(client))),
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
   * Creates the shared stream of a channel, which removes itself when it has no subscribers left
   */
  #open(channel: string): Observable<string | null> {
    const quoted = PgNotifications.#quote(channel);
    const shared = this.#client$.pipe(
      switchMap(client =>
        concat(
          defer(() => client.query(`LISTEN ${quoted}`)).pipe(map(() => null)),
          fromEvent<pg.Notification>(client, 'notification').pipe(
            filter(notification => notification.channel === channel),
            map(notification => notification.payload ?? ''),
          ),
        ).pipe(finalize(() => void client.query(`UNLISTEN ${quoted}`).catch(() => undefined))),
      ),
      finalize(() => this.#channels.delete(channel)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    this.#channels.set(channel, shared);

    return shared;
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
