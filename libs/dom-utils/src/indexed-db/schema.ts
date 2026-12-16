/**
 * The types of one object store: its key, its records and, by index name, the key each index sorts by.
 *
 * ```ts
 * interface Chunks {
 *   key: [contentId: string, index: number];
 *   value: { contentId: string; index: number; data: Blob; lastAccess: number };
 *   indexes: { byLastAccess: number };
 * }
 * ```
 */
export interface IndexedDbStoreSchema {
  key: IDBValidKey;
  value: unknown;
  indexes?: Record<string, IDBValidKey>;
}

/**
 * The types of a database's object stores, by store name. Describe the current version: migration
 * steps work on older shapes and see the stores untyped.
 *
 * ```ts
 * interface AppDb {
 *   chunks: Chunks;
 *   settings: { key: string; value: unknown };
 * }
 *
 * const db = new IndexedDb<AppDb>('my-app', { migrations });
 * ```
 */
export type IndexedDbSchema<Schema = Record<string, IndexedDbStoreSchema>> = { [Name in keyof Schema]: IndexedDbStoreSchema };

/** The names of a store's indexes */
export type IndexedDbIndexName<S extends IndexedDbStoreSchema> = keyof NonNullable<S['indexes']> & string;

/** The key an index of a store sorts by */
export type IndexedDbIndexKey<S extends IndexedDbStoreSchema, I extends IndexedDbIndexName<S>> = NonNullable<S['indexes']>[I] & IDBValidKey;
