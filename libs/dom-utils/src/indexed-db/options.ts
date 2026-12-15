import { IndexedDbMigrationStep } from './migration';

/**
 * Options of an {@link IndexedDb}
 */
export interface IndexedDbOptions {
  /**
   * The steps that build the database, oldest first: the database's version is the number of steps.
   * Only ever append to the list; never change or remove a step that was released, as databases out
   * there already ran it. A new database runs every step, an older one only those it has not run yet.
   */
  migrations: readonly [IndexedDbMigrationStep, ...IndexedDbMigrationStep[]];

  /**
   * The IndexedDB to use, e.g. a fake one in tests
   *
   * @default globalThis.indexedDB
   */
  factory?: IDBFactory;

  /**
   * How durable writes must be before their transaction commits. `relaxed` is faster and fits data
   * that can be fetched again (caches); `strict` waits for the disk. Each store and transaction can override it.
   *
   * @default 'default' (the browser's choice)
   */
  durability?: IDBTransactionDurability;

  /**
   * Called when an upgrade waits for other tabs that still have the older version open, e.g. to ask
   * the user to close them. The upgrade goes on once they have closed it (instances of this class
   * close theirs at once).
   */
  onBlocked?: (event: IDBVersionChangeEvent) => void;
}

/**
 * Options of `db.store(name, options)` and `db.transaction(..., options)`
 */
export interface IndexedDbTransactionOptions {
  /** How durable writes must be before the transaction commits; the database's `durability` by default */
  durability?: IDBTransactionDurability;
}
