import { noop } from '@telperion/js-utils/function/noop';

import { IndexedDbQuery } from './key-range';
import { IndexedDbStore, IndexedDbUpdate } from './store';
import { IndexedDbStoreSchema } from './schema';
import { IdbCompare, StoreScope, StoreScopes } from './store-scope';

/**
 * One step of a database's migration list: it upgrades the database to the version of its position
 * in the list (the first step to version 1). Steps run in one transaction, so they may only wait for
 * the requests they make (no `fetch`, no timers): the transaction commits when nothing is pending.
 * A step that throws rolls back the whole upgrade.
 */
export type IndexedDbMigrationStep = (migration: IndexedDbMigration) => unknown;

/**
 * The records of a store as a migration sees them: of any shape, as they were stored by an older version
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type IndexedDbMigrationRecords = IndexedDbStoreSchema & { value: any };

/**
 * An object store during a migration: the reads and writes of every store, and changes to its indexes.
 * Its records are untyped, as a migration sees them in an older shape.
 */
export class IndexedDbMigrationStore extends IndexedDbStore<IndexedDbMigrationRecords> {
  /**
   * @param scope The upgrade transaction
   * @param name The object store's name
   * @param objectStore The object store itself
   */
  constructor(scope: StoreScope, name: string, readonly objectStore: IDBObjectStore) {
    super(scope, name);
  }

  /**
   * Creates an index
   *
   * @param name The index's name
   * @param keyPath What it sorts by: a property path, or several for a compound index key
   * @param options `unique` to refuse two records with the same index key, `multiEntry` to index each item of an array
   * @returns The store, to create more
   */
  createIndex(name: string, keyPath: string | string[], options?: IDBIndexParameters): this {
    this.objectStore.createIndex(name, keyPath, options);

    return this;
  }

  /**
   * Deletes an index
   *
   * @param name The index's name
   * @returns The store
   */
  deleteIndex(name: string): this {
    this.objectStore.deleteIndex(name);

    return this;
  }
}

/**
 * What a migration step works with: changes to the object stores and indexes, and the reads and
 * writes of their records, all in the upgrade transaction.
 *
 * ```ts
 * const migrations: IndexedDbMigrationStep[] = [
 *   m => m.createStore('chunks', { keyPath: ['contentId', 'index'] }),
 *   m => m.store('chunks').createIndex('byLastAccess', 'lastAccess'),
 *   m => m.update('chunks', chunk => ({ ...chunk, lastAccess: 0 })),
 *   m => m.renameStore('meta', 'manifests'),
 * ];
 * ```
 */
export class IndexedDbMigration {
  readonly #scope: StoreScope;

  /**
   * @param database The database being upgraded
   * @param transaction The upgrade transaction
   * @param cmp Compares keys
   */
  constructor(readonly database: IDBDatabase, readonly transaction: IDBTransaction, cmp: IdbCompare) {
    // Nobody else can see the database during an upgrade: there is nobody to announce changes to
    this.#scope = StoreScopes.bound(transaction, noop, cmp);
  }

  /**
   * Creates an object store
   *
   * @param name The store's name
   * @param options `keyPath` to take keys from the records (several paths for a compound key),
   * `autoIncrement` to generate them
   * @returns The new store
   */
  createStore(name: string, options?: IDBObjectStoreParameters): IndexedDbMigrationStore {
    this.database.createObjectStore(name, options);

    return this.store(name);
  }

  /**
   * Deletes an object store and its records
   *
   * @param name The store's name
   */
  deleteStore(name: string): void {
    this.database.deleteObjectStore(name);
  }

  /**
   * Renames an object store, keeping its records and indexes
   *
   * @param from Its name now
   * @param to Its new name
   * @returns The renamed store
   */
  renameStore(from: string, to: string): IndexedDbMigrationStore {
    this.transaction.objectStore(from).name = to;

    return this.store(to);
  }

  /**
   * An existing object store
   *
   * @param name The store's name
   */
  store(name: string): IndexedDbMigrationStore {
    return new IndexedDbMigrationStore(this.#scope, name, this.transaction.objectStore(name));
  }

  /**
   * Changes or deletes the records of a store one by one: see {@link IndexedDbStore.update}
   *
   * @param name The store's name
   * @param change Gives each record's new value: the value itself keeps it, `undefined` deletes it
   * @param query The records to visit: a key, a range, or every record (default)
   */
  update(name: string, change: IndexedDbUpdate<IndexedDbMigrationRecords>, query?: IndexedDbQuery): Promise<{ put: IDBValidKey[]; deleted: IDBValidKey[] }> {
    return this.store(name).update(change, query);
  }
}
