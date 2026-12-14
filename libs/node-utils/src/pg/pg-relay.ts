import { defer, exhaustMap, filter, from, map, merge, mergeMap, type Observable, repeat, retry, takeWhile, tap, timer } from 'rxjs';

import { pgIdentifier, type PgName, type PgQueryable, pgRows } from './pg-queryable';

/**
 * An outbox relay: hands the rows of an outbox table to named consumers in the order of its sequence column, each
 * consumer with a durable cursor
 *
 * - A consumer's place is a row of the cursor table. The row is locked while a batch is handed over
 *   (`FOR UPDATE SKIP LOCKED`), so when several instances of a service run the relay, one at a time feeds a consumer
 *   and the others skip it.
 * - A batch and the cursor's move commit in one transaction ({@link PgRelay.Consumer.consume} gets its session), so
 *   what a consumer writes there is written exactly once per row. Work that can fail or take long (a request to
 *   another system) is queued there and done elsewhere, at least once.
 * - It reads only up to the {@link PgOutboxWatermark}, so a row that commits late is never passed.
 * - It polls rather than listens: the watermark has to look again anyway until the transactions around a row have
 *   ended, and retries need a clock.
 * - It knows neither what the rows are nor what a consumer does with them.
 *
 * The cursor table is the service's to create, with one row per consumer; a consumer without a row is not fed:
 *
 * ```sql
 * CREATE TABLE relay_cursor (
 *   consumer   text        PRIMARY KEY,
 *   seq        bigint      NOT NULL,
 *   updated_at timestamptz NOT NULL DEFAULT now()
 * );
 *
 * -- a consumer that starts with the rows to come (0 instead of the subquery: with every row there is)
 * INSERT INTO relay_cursor (consumer, seq) SELECT 'mailer', COALESCE(max(seq), 0) FROM outbox;
 * ```
 *
 * ```typescript
 * import { PgOutboxWatermark, PgRelay } from '@telperion/node-utils/pg';
 * import { interval } from 'rxjs';
 *
 * const relay = new PgRelay(dataSource, {
 *   source: PgRelay.rows('outbox'),
 *   watermark: new PgOutboxWatermark(dataSource, { table: 'outbox' }),
 *   consumers: [{ name: 'mailer', consume: (tx, rows) => tx.query('INSERT INTO mail_queue …', [rows.map(row => row['id'])]) }],
 *   failed: error => console.error(error),
 * });
 *
 * relay.run(interval(1000)).subscribe(); // until unsubscribed
 * ```
 *
 * Requires `rxjs` in your project.
 *
 * @typeParam S The session of a transaction, e.g. a TypeORM `EntityManager`
 * @typeParam E A row of the outbox, as the source reads it
 */
export class PgRelay<S extends PgQueryable, E> {
  /**
   * Most rows handed to a consumer in one transaction, unless the options say otherwise
   */
  static readonly BATCH = 200;

  /**
   * Pause after a failed round before the relay starts again, in ms, unless the options say otherwise
   */
  static readonly RESTART = 5000;

  /**
   * The cursor table, unless the options name one
   */
  static readonly CURSORS = 'relay_cursor';

  readonly #database: PgRelay.Database<S>;
  readonly #options: PgRelay.Options<S, E>;
  readonly #batch: number;
  readonly #statements: Record<'peek' | 'lock' | 'move', string>;

  /**
   * @param database Runs queries and opens transactions: a TypeORM `DataSource`, or anything with the same
   *   `query(text, values)` and `transaction(work)`
   * @param options The outbox, its watermark and the consumers
   */
  constructor(database: PgRelay.Database<S>, options: PgRelay.Options<S, E>) {
    this.#database = database;
    this.#options = options;
    this.#batch = options.batch ?? PgRelay.BATCH;
    this.#statements = PgRelay.#cursorStatements(options.cursors ?? PgRelay.CURSORS);
  }

  /**
   * The relay over `ticks`: each tick looks at the watermark, then feeds every consumer that is behind it, batch
   * after batch. Emits the size of each batch handed over. Ticks that arrive while consumers are fed are skipped; a
   * failure (of the database, or of a consumer) is given to `failed` and the relay starts again after `restart` ms,
   * so the stream never errors. Cold: it runs while it is subscribed.
   *
   * @param ticks When to look, e.g. `interval(1000)`
   */
  run(ticks: Observable<unknown>): Observable<number> {
    const { watermark, consumers, failed = () => undefined, restart = PgRelay.RESTART } = this.#options;

    return watermark.watch(ticks).pipe(
      exhaustMap(safe => merge(...consumers.map(consumer => this.#feed(consumer, safe)))),
      tap({ error: failed }),
      retry({ delay: () => timer(restart) }),
    );
  }

  /**
   * Hands `consumer` its next batch of rows up to `safe` and moves its cursor past them, in one transaction. A
   * consumer that is up to date gets an empty batch.
   *
   * @param consumer One of the consumers
   * @param safe How far the outbox is settled, see {@link PgOutboxWatermark}
   * @returns How many rows it handed over: none when the consumer is up to date, has no cursor row, or another
   *   instance is feeding it
   */
  advance(consumer: PgRelay.Consumer<S, E>, safe: number): Promise<number> {
    const { source } = this.#options;

    return this.#database.transaction(async session => {
      const cursors = pgRows<PgRelay.Cursor>(await session.query(this.#statements.lock, [consumer.name]));
      const batches = await Promise.all(
        cursors.map(async cursor => {
          const events = await source.read(session, { after: Number(cursor.seq), upTo: safe, limit: this.#batch });

          await consumer.consume(session, events);
          await session.query(this.#statements.move, [consumer.name, events.map(event => source.seq(event)).at(-1) ?? Number(cursor.seq)]);

          return events.length;
        }),
      );

      return batches.reduce((sum, count) => sum + count, 0);
    });
  }

  /**
   * A source that reads the rows of a table as the driver gives them (every column, `bigint` as text)
   *
   * @param table The outbox table, e.g. `'outbox'` or `['app', 'outbox']`
   * @param column Its sequence column
   */
  static rows<S extends PgQueryable>(table: PgName, column = 'seq'): PgRelay.Source<S, Record<string, unknown>> {
    const [from, by] = [table, column].map(pgIdentifier);
    const text = `SELECT * FROM ${from} WHERE ${by} > $1 AND ${by} <= $2 ORDER BY ${by} LIMIT $3`;

    return {
      read: (session, { after, upTo, limit }) => session.query(text, [after, upTo, limit]).then(result => pgRows<Record<string, unknown>>(result)),
      seq: row => Number(row[column]),
    };
  }

  /**
   * Feeds a consumer whose cursor is behind `safe` until a batch comes back short
   */
  #feed(consumer: PgRelay.Consumer<S, E>, safe: number): Observable<number> {
    return defer(() => this.#database.query(this.#statements.peek, [consumer.name])).pipe(
      mergeMap(result => from(pgRows<PgRelay.Cursor>(result))),
      map(cursor => Number(cursor.seq)),
      filter(seq => seq < safe),
      mergeMap(() =>
        defer(() => this.advance(consumer, safe)).pipe(
          repeat(),
          takeWhile(count => count === this.#batch, true),
        ),
      ),
    );
  }

  /**
   * The statements that read, lock and move a consumer's cursor (`$1` the consumer, `$2` the new place)
   */
  static #cursorStatements(cursors: PgName): Record<'peek' | 'lock' | 'move', string> {
    const table = pgIdentifier(cursors);
    const peek = `SELECT "seq"::text AS "seq" FROM ${table} WHERE "consumer" = $1`;

    return {
      peek,
      lock: `${peek} FOR UPDATE SKIP LOCKED`,
      move: `UPDATE ${table} SET "seq" = $2, "updated_at" = now() WHERE "consumer" = $1`,
    };
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the relay's types belong to PgRelay
export namespace PgRelay {
  /**
   * Runs queries on their own and opens transactions, e.g. a TypeORM `DataSource`
   */
  export interface Database<S extends PgQueryable> extends PgQueryable {
    transaction<T>(work: (session: S) => Promise<T>): Promise<T>;
  }

  /**
   * How far the outbox can be read, e.g. a {@link PgOutboxWatermark}
   */
  export interface Watermark {
    watch(ticks: Observable<unknown>): Observable<number>;
  }

  /**
   * The rows a batch may hold
   */
  export interface Range {
    /** The consumer's cursor: rows after it */
    readonly after: number;
    /** The watermark: rows up to and including it */
    readonly upTo: number;
    /** At most this many */
    readonly limit: number;
  }

  /**
   * Reads the outbox for the relay, e.g. {@link PgRelay.rows}, or a TypeORM repository's `find` for entities
   */
  export interface Source<S, E> {
    /**
     * The rows of `range`, lowest sequence value first, read in the session of the transaction
     */
    read(session: S, range: Range): Promise<readonly E[]>;

    /**
     * A row's sequence value
     */
    seq(event: E): number;
  }

  /**
   * Something the relay feeds. It gets every row, in order.
   */
  export interface Consumer<S, E> {
    /**
     * Names the consumer's row in the cursor table
     */
    readonly name: string;

    /**
     * Takes the next rows, in order, inside the transaction that moves the consumer's cursor past them: what it
     * writes with `session` is written exactly once per row, and when it rejects nothing is written and the rows
     * come again. The batch is empty when the consumer is up to date.
     */
    consume(session: S, events: readonly E[]): Promise<unknown>;
  }

  /**
   * A row of the cursor table, as it is read
   */
  export interface Cursor {
    readonly seq: string;
  }

  /**
   * Options of a {@link PgRelay}
   */
  export interface Options<S, E> {
    /**
     * Reads the outbox
     */
    readonly source: Source<S, E>;

    /**
     * How far the outbox may be read
     */
    readonly watermark: Watermark;

    /**
     * Who gets the rows; each needs its row in the cursor table
     */
    readonly consumers: readonly Consumer<S, E>[];

    /**
     * The cursor table
     *
     * @default 'relay_cursor'
     */
    readonly cursors?: PgName;

    /**
     * Most rows handed to a consumer in one transaction
     *
     * @default 200
     */
    readonly batch?: number;

    /**
     * Pause after a failed round before the relay starts again, in ms
     *
     * @default 5000
     */
    readonly restart?: number;

    /**
     * Gets each failure of a round, e.g. to log it; the relay starts again either way
     *
     * @default ignores it
     */
    readonly failed?: (error: unknown) => void;
  }
}
