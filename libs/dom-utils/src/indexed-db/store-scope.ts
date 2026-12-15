import { IndexedDbChange } from './change';
import { IdbEvents } from './idb-events';

/** Compares two keys the way the database sorts them: negative, zero or positive */
export type IdbCompare = (first: IDBValidKey, second: IDBValidKey) => number;

/** Collects a change a piece of work made, to announce it once its transaction committed */
export type IdbReport = (change: IndexedDbChange) => void;

/**
 * Where the requests of a store run: in a transaction of their own, which commits before the result
 * is given, or in a transaction someone else opened and commits (`db.transaction(...)`, a migration).
 *
 * Stores and indexes see only this, so one code path serves every kind of transaction.
 *
 * @internal
 */
export interface StoreScope {
  readonly cmp: IdbCompare;

  /**
   * Runs work on an object store
   *
   * @param store The store's name
   * @param mode What the work does
   * @param work Makes the requests, and reports the changes they make
   * @returns The work's result, once it is final
   */
  run<T>(store: string, mode: IDBTransactionMode, work: (store: IDBObjectStore, report: IdbReport) => Promise<T>): Promise<T>;
}

/**
 * The kinds of {@link StoreScope}
 *
 * @internal
 */
export class StoreScopes {
  /**
   * A transaction of its own for every piece of work
   *
   * @param database The connection to open the transactions on
   * @param durability How durable the writes must be before the transaction commits
   * @param announce Hears the changes of every committed transaction
   * @param cmp Compares keys
   */
  static own(database: () => Promise<IDBDatabase>, durability: IDBTransactionDurability | undefined, announce: (changes: IndexedDbChange[]) => void, cmp: IdbCompare): StoreScope {
    return {
      cmp,
      run: async (store, mode, work) => StoreScopes.settle((await database()).transaction(store, mode, { durability }), announce, (transaction, report) => work(transaction.objectStore(store), report)),
    };
  }

  /**
   * The transaction someone else opened and commits
   *
   * @param transaction The transaction
   * @param report Collects the changes, for whoever commits it
   * @param cmp Compares keys
   */
  static bound(transaction: IDBTransaction, report: IdbReport, cmp: IdbCompare): StoreScope {
    return {
      cmp,
      run: (store, _mode, work) => work(transaction.objectStore(store), report),
    };
  }

  /**
   * Runs work in a transaction, waits for it to commit and announces what the work changed. When the
   * work fails, the transaction is aborted, so none of its writes are kept.
   *
   * @param transaction The transaction, just opened
   * @param announce Hears the changes once the transaction committed
   * @param work Makes the requests, and reports the changes they make
   * @returns The work's result
   */
  static async settle<T>(transaction: IDBTransaction, announce: (changes: IndexedDbChange[]) => void, work: (transaction: IDBTransaction, report: IdbReport) => T | Promise<T>): Promise<T> {
    const changes: IndexedDbChange[] = [];
    // A microtask, so a body that throws at once rejects instead of throwing
    const result = Promise.resolve().then(() => work(transaction, change => void changes.push(change)));
    const [value] = await Promise.all([
      result.catch(error => Promise.reject((IdbEvents.abort(transaction), error))),
      IdbEvents.done(transaction),
    ]);

    announce(changes);

    return value;
  }
}
