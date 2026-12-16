import { IndexedDbSchema } from './schema';
import { IndexedDbStore } from './store';
import { StoreScope } from './store-scope';

/**
 * A transaction over several object stores, as `db.transaction(...)` hands it to its body: every
 * read and write of its stores runs in it, so they see one snapshot and are kept or rolled back together.
 *
 * Wait only for its own requests inside the body (no `fetch`, no timers): the transaction commits as
 * soon as nothing is pending, and later requests fail.
 *
 * @template Schema - The database's types
 * @template Names - The stores the transaction covers
 */
export class IndexedDbTransaction<Schema extends IndexedDbSchema<Schema>, Names extends keyof Schema & string> {
  readonly #scope: StoreScope;

  /**
   * @param transaction The IndexedDB transaction, e.g. to abort it
   * @param scope Runs the requests of its stores in it
   */
  constructor(readonly transaction: IDBTransaction, scope: StoreScope) {
    this.#scope = scope;
  }

  /**
   * One of the transaction's stores
   *
   * @param name The store's name
   */
  store<N extends Names>(name: N): IndexedDbStore<Schema[N]> {
    return new IndexedDbStore<Schema[N]>(this.#scope, name);
  }
}
