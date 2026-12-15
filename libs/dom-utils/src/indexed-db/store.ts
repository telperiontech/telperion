import { IdbCursor } from './cursor';
import { IdbEvents } from './idb-events';
import { IndexedDbQuery, KeyRange } from './key-range';
import { IndexedDbReader } from './reader';
import { IndexedDbIndexName, IndexedDbStoreSchema } from './schema';
import { IndexedDbIndex } from './store-index';
import { IdbReport, StoreScope } from './store-scope';

/**
 * Gives the new value of a record for {@link IndexedDbStore.update}: the value itself keeps the
 * record as it is, `undefined` deletes it. It runs inside the transaction: it must not wait for anything.
 */
export type IndexedDbUpdate<S extends IndexedDbStoreSchema> = (value: S['value'], key: S['key']) => S['value'] | undefined;

/**
 * An object store: reads, writes and iterations of its records. Get it with `db.store(name)`, or with
 * `tx.store(name)` inside `db.transaction(...)`.
 *
 * Outside a transaction every call runs in a transaction of its own and resolves once that committed,
 * so the change is visible to every reader and has been announced to {@link IndexedDb.changes}.
 *
 * Values are stored as the browser's structured clone: plain data, `Date`, `Map`, `Set`, `ArrayBuffer`,
 * typed arrays, `Blob` and `File`. Store files as `Blob`s: the browser keeps them on disk and reads
 * them only when asked, where an `ArrayBuffer` is read into memory with the record.
 *
 * ```ts
 * const chunks = db.store('chunks', { durability: 'relaxed' });
 *
 * await chunks.putAll(received);                                     // one transaction
 * const count = await chunks.count(KeyRange.prefix(['video-1']));
 * await chunks.delete(KeyRange.prefix(['video-1']));
 * ```
 *
 * @template S - The store's types
 */
export class IndexedDbStore<S extends IndexedDbStoreSchema = IndexedDbStoreSchema> extends IndexedDbReader<S, S['key']> {
  /**
   * @param scope Where the requests run
   * @param name The object store's name
   */
  constructor(scope: StoreScope, name: string) {
    super(scope, name);
  }

  /** The object store's name */
  get name(): string {
    return this.storeName;
  }

  protected source(store: IDBObjectStore): IDBObjectStore {
    return store;
  }

  /**
   * One of the store's indexes
   *
   * @param name The index's name
   */
  index<I extends IndexedDbIndexName<S>>(name: I): IndexedDbIndex<S, I> {
    return new IndexedDbIndex<S, I>(this.scope, this.storeName, name);
  }

  /**
   * Adds a record; rejects when one with the same key exists
   *
   * @param value The record
   * @param key Its key, only for a store without a key path
   * @returns The record's key (the generated one, for an auto-increment store)
   */
  add(value: S['value'], ...key: [key?: S['key']]): Promise<S['key']> {
    return this.#write((store, report) => this.#put(store.add(value, ...key), report));
  }

  /**
   * Adds a record, or replaces the one with the same key
   *
   * @param value The record
   * @param key Its key, only for a store without a key path
   * @returns The record's key (the generated one, for an auto-increment store)
   */
  put(value: S['value'], ...key: [key?: S['key']]): Promise<S['key']> {
    return this.#write((store, report) => this.#put(store.put(value, ...key), report));
  }

  /**
   * Adds or replaces many records in one transaction: all of them are written, or none
   *
   * @param values The records; their keys come from the store's key path or key generator
   * @returns Their keys, in the same order
   */
  putAll(values: readonly S['value'][]): Promise<S['key'][]> {
    return this.#write(async (store, report) => {
      // Each put in a microtask of its own, so one that throws at once still leaves every request handled
      const keys = await Promise.all(values.map(value => Promise.resolve().then(() => IdbEvents.result(store.put(value))))) as S['key'][];

      report({ store: this.storeName, type: 'put', keys });

      return keys;
    });
  }

  /**
   * Deletes the record of a key, or every record of a range
   *
   * @param query A key or a range
   */
  delete(query: S['key'] | IDBKeyRange): Promise<void> {
    return this.#write(async (store, report) => {
      await IdbEvents.result(store.delete(query));

      report(KeyRange.isRange(query) ? { store: this.storeName, type: 'delete', range: KeyRange.bounds(query) } : { store: this.storeName, type: 'delete', keys: [query] });
    });
  }

  /**
   * Deletes every record
   */
  clear(): Promise<void> {
    return this.#write(async (store, report) => {
      await IdbEvents.result(store.clear());

      report({ store: this.storeName, type: 'delete', range: KeyRange.bounds(undefined) });
    });
  }

  /**
   * Changes or deletes records one by one, in one transaction: e.g. to evict stale entries, or to
   * reshape records in a migration.
   *
   * ```ts
   * // Delete every chunk not used for a week, keep the others
   * await chunks.update(chunk => (chunk.lastAccess < weekAgo ? undefined : chunk));
   * ```
   *
   * @param change Gives each record's new value: the value itself keeps it, `undefined` deletes it
   * @param query The records to visit: a key, a range, or every record (default)
   * @returns The keys of the records it replaced and of those it deleted
   */
  update(change: IndexedDbUpdate<S>, query?: IndexedDbQuery<S['key']>): Promise<{ put: S['key'][]; deleted: S['key'][] }> {
    return this.#write(async (store, report) => {
      const changed = await IdbCursor.update(store, query ?? null, change) as { put: S['key'][]; deleted: S['key'][] };

      report({ store: this.storeName, type: 'put', keys: changed.put });
      report({ store: this.storeName, type: 'delete', keys: changed.deleted });

      return changed;
    });
  }

  #write<T>(work: (store: IDBObjectStore, report: IdbReport) => Promise<T>): Promise<T> {
    return this.scope.run(this.storeName, 'readwrite', work);
  }

  async #put(request: IDBRequest<IDBValidKey>, report: IdbReport): Promise<S['key']> {
    const key = await IdbEvents.result(request) as S['key'];

    report({ store: this.storeName, type: 'put', keys: [key] });

    return key;
  }
}
