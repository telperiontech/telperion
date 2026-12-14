import { from, map, mergeScan, type Observable } from 'rxjs';

import { pgIdentifier, type PgName, type PgQueryable, pgRows } from './pg-queryable';
import type { PgStatement } from './pg-statement';

/**
 * How far an outbox table can be read in the order of its sequence column without missing a row
 *
 * A sequence value (`bigserial`, an identity column) is given when a row is inserted, not when its transaction
 * commits. A reader that follows the column alone can therefore pass a row that commits later: 11 commits, the reader
 * moves past it, then 10 commits and is never read. A reader with a durable position (see {@link PgRelay}) must not.
 *
 * So the watermark waits. When it sees rows past its last mark, it notes the highest committed value and takes a
 * transaction id after it (a **mark**). Every transaction that holds a lower value is older than that id, so once no
 * transaction older than the mark runs any more (`pg_snapshot_xmin(pg_current_snapshot())` has passed it), everything
 * up to the mark's value is **settled**: committed, or never going to be.
 *
 * - A transaction id is only taken when there is something new, so an idle database uses none.
 * - The settled value never moves back, and starts at 0 with each subscription: the first rows are settled on the
 *   second look at the earliest.
 * - Any write transaction that stays open holds the watermark back, in whichever database of the server it runs; a
 *   transaction that only reads does not.
 *
 * It holds as long as:
 *
 * - **A transaction has its id before it inserts into the outbox.** One that inserted, updated, deleted or locked
 *   (`FOR UPDATE`) a row before has; a transaction that writes nothing else runs `SELECT pg_current_xact_id()` first.
 * - **The sequence has `CACHE 1`** (the default), so its values are handed out in order across connections.
 * - The values fit a JavaScript number (below 2^53).
 * - The looks run on their own, not inside a longer transaction.
 *
 * ```typescript
 * import { PgOutboxWatermark } from '@telperion/node-utils/pg';
 * import { distinctUntilChanged, interval } from 'rxjs';
 *
 * const watermark = new PgOutboxWatermark(dataSource, { table: 'outbox' }); // or a pg Pool
 *
 * watermark.watch(interval(1000)).pipe(distinctUntilChanged()).subscribe(settled => readUpTo(settled));
 * ```
 *
 * Requires Postgres 13 or later, and `rxjs` in your project for {@link watch}.
 */
export class PgOutboxWatermark {
  /**
   * Before the first look nothing is known to be settled
   */
  static readonly START: PgOutboxWatermark.State = { safe: 0, marks: [] };

  /**
   * The sequence column, unless the options name one
   */
  static readonly #COLUMN = 'seq';

  readonly #database: PgQueryable;
  readonly #options: PgOutboxWatermark.Options;

  /**
   * @param database Runs the looks, each on its own: a `pg` `Pool` or `Client`, or a TypeORM `DataSource`
   * @param options The outbox table and its sequence column
   */
  constructor(database: PgQueryable, options: PgOutboxWatermark.Options) {
    this.#database = database;
    this.#options = options;
  }

  /**
   * The settled value after each tick: one look per tick, one at a time (ticks that arrive during a look wait).
   * Cold: each subscription starts from {@link START}.
   *
   * @param ticks When to look, e.g. `interval(1000)`
   */
  watch(ticks: Observable<unknown>): Observable<number> {
    return ticks.pipe(
      mergeScan(
        state => from(this.look(PgOutboxWatermark.marked(state))).pipe(map(look => PgOutboxWatermark.settle(state, look))),
        PgOutboxWatermark.START,
        1,
      ),
      map(state => state.safe),
    );
  }

  /**
   * Looks at the outbox once; takes a mark when rows past `marked` are committed
   *
   * @param marked The value the outbox is marked up to, see {@link marked}
   */
  look(marked: number): Promise<PgOutboxWatermark.Look> {
    const { text, values } = PgOutboxWatermark.statement(this.#options, marked);

    return this.#database
      .query(text, values)
      .then(result => pgRows<{ seq: string; xmin: string; mark: string | null }>(result))
      .then(([row]) => ({ seq: Number(row.seq), xmin: BigInt(row.xmin), mark: [row.mark].flatMap(mark => mark ?? []).map(BigInt) }));
  }

  /**
   * The statement of a look: the highest committed value (0 for an empty table), the oldest transaction still
   * running, and a new transaction id when the highest value is past `marked`. All three as text.
   *
   * @param options The outbox table and its sequence column
   * @param marked The value the outbox is marked up to
   */
  static statement({ table, column = PgOutboxWatermark.#COLUMN }: PgOutboxWatermark.Options, marked: number): PgStatement {
    return {
      text:
        `SELECT latest."seq"::text AS "seq", pg_snapshot_xmin(pg_current_snapshot())::text AS "xmin", ` +
        `CASE WHEN latest."seq" > $1 THEN pg_current_xact_id()::text END AS "mark" ` +
        `FROM (SELECT COALESCE(max(${pgIdentifier(column)}), 0) AS "seq" FROM ${pgIdentifier(table)}) latest`,
      values: [marked],
    };
  }

  /**
   * The state after a look: marks no older transaction outlives are settled, the others (and a new one) wait
   *
   * @param state What was known before
   * @param look What the outbox looks like now
   */
  static settle(state: PgOutboxWatermark.State, look: PgOutboxWatermark.Look): PgOutboxWatermark.State {
    const marks = [...state.marks, ...look.mark.map((xid): PgOutboxWatermark.Mark => ({ seq: look.seq, xid }))];

    return {
      safe: Math.max(state.safe, ...marks.filter(mark => mark.xid < look.xmin).map(mark => mark.seq)),
      marks: marks.filter(mark => mark.xid >= look.xmin),
    };
  }

  /**
   * The value the outbox is marked up to: rows past it need a new mark
   *
   * @param state What is known of the outbox
   */
  static marked(state: PgOutboxWatermark.State): number {
    return Math.max(state.safe, ...state.marks.map(mark => mark.seq));
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the watermark's types belong to PgOutboxWatermark
export namespace PgOutboxWatermark {
  /**
   * Which table the watermark watches
   */
  export interface Options {
    /**
     * The outbox table, e.g. `'outbox'` or `['app', 'outbox']`
     */
    readonly table: PgName;

    /**
     * Its sequence column
     *
     * @default 'seq'
     */
    readonly column?: string;
  }

  /**
   * A point up to which the outbox is settled once every transaction older than `xid` has ended
   */
  export interface Mark {
    readonly seq: number;
    readonly xid: bigint;
  }

  /**
   * One look at the outbox
   */
  export interface Look {
    /**
     * The highest committed value; 0 for an empty table
     */
    readonly seq: number;

    /**
     * The oldest transaction still running (or the next one, when none is)
     */
    readonly xmin: bigint;

    /**
     * A transaction id taken after `seq` was read, when there were rows past the last mark; none otherwise
     */
    readonly mark: readonly bigint[];
  }

  /**
   * What is known of the outbox between looks
   */
  export interface State {
    /**
     * Every row up to here is committed or never will be: no running transaction can still add one
     */
    readonly safe: number;

    /**
     * Marks whose older transactions have not all ended yet, oldest first
     */
    readonly marks: readonly Mark[];
  }
}
