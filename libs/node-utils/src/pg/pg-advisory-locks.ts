import { defer, lastValueFrom, type Observable, type ObservableInput, switchMap } from 'rxjs';

import type { PgStatement } from './pg-statement';

/**
 * Postgres transaction-level advisory locks (`pg_advisory_xact_lock`) on string keys
 *
 * Use them to serialize changes that check something first and then write, e.g. "add a member unless the
 * organization has reached its limit": two requests at the same moment would both pass the check, unless each
 * holds the organization's lock. The locks are released when the transaction ends.
 *
 * - Keys are hashed to a 64-bit lock id with `hashtextextended(key, 0)`; prefix them (`organization:<id>`) so
 *   unrelated keys don't share a lock by accident.
 * - The locks of a call are taken in one query, distinct and sorted, so two calls that share keys never deadlock.
 *
 * ```typescript
 * import { PgAdvisoryLocks } from '@telperion/node-utils/pg';
 *
 * // TypeORM: a DataSource or an EntityManager
 * PgAdvisoryLocks.transaction(dataSource, [`organization:${id}`], manager =>
 *   manager.query('INSERT INTO members … WHERE (SELECT count(*) …) < $2 RETURNING *', [userId, limit]),
 * ).subscribe(rows => …);
 *
 * // pg: inside a transaction you opened
 * await client.query(PgAdvisoryLocks.statement([`organization:${id}`]));
 * ```
 *
 * Requires `rxjs` in your project for {@link PgAdvisoryLocks.transaction}; nothing for {@link PgAdvisoryLocks.statement}.
 */
export class PgAdvisoryLocks {
  /**
   * Takes the lock of every distinct key of `$1`, sorted, and waits until each is free
   */
  static readonly #LOCK =
    'SELECT pg_advisory_xact_lock(hashtextextended(key, 0)) FROM (SELECT DISTINCT unnest($1::text[]) AS key ORDER BY key) AS keys';

  /**
   * Postgres' default isolation level, used when a call names none
   */
  static readonly #READ_COMMITTED = 'READ COMMITTED';

  /**
   * The statement that takes the locks of `keys` until the current transaction ends: run it first in a transaction
   *
   * @param keys Lock keys; duplicates are taken once
   */
  static statement(keys: readonly string[]): PgStatement {
    return { text: PgAdvisoryLocks.#LOCK, values: [[...keys]] };
  }

  /**
   * Runs `work` in a new transaction that holds the locks of `keys`. Cold: each subscription runs its own
   * transaction, which commits after `work` completes and rolls back when it errors. Emits the last value of `work`.
   *
   * @param database Opens transactions: a TypeORM `DataSource` or `EntityManager`, or anything with the same
   *   `transaction(isolationLevel, work)` and a session with `query(text, values)`
   * @param keys Lock keys; duplicates are taken once
   * @param work The changes to make while the locks are held: a promise or an observable
   */
  static transaction<S extends PgAdvisoryLocks.Session, I extends string, T>(
    database: PgAdvisoryLocks.Database<S, I>,
    keys: readonly string[],
    work: (session: S) => ObservableInput<T>,
    options: PgAdvisoryLocks.TransactionOptions<I> = {},
  ): Observable<T> {
    const { text, values } = PgAdvisoryLocks.statement(keys);
    const isolationLevel = options.isolationLevel ?? (PgAdvisoryLocks.#READ_COMMITTED as I);

    return defer(() =>
      database.transaction(isolationLevel, session =>
        lastValueFrom(defer(() => session.query(text, values)).pipe(switchMap(() => work(session)))),
      ),
    );
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the transaction types belong to PgAdvisoryLocks
export namespace PgAdvisoryLocks {
  /**
   * A connection inside a transaction, e.g. a TypeORM `EntityManager`
   */
  export interface Session {
    query(text: string, values: unknown[]): Promise<unknown>;
  }

  /**
   * Opens transactions, e.g. a TypeORM `DataSource` or `EntityManager`
   */
  export interface Database<S extends Session, I extends string> {
    transaction<T>(isolationLevel: I, work: (session: S) => Promise<T>): Promise<T>;
  }

  /**
   * Options of {@link PgAdvisoryLocks.transaction}
   */
  export interface TransactionOptions<I extends string> {
    /**
     * The transaction's isolation level
     *
     * @default 'READ COMMITTED'
     */
    readonly isolationLevel?: I;
  }
}
