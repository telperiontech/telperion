import { IndexedDbReader } from './reader';
import { IndexedDbIndexKey, IndexedDbIndexName, IndexedDbStoreSchema } from './schema';
import { StoreScope } from './store-scope';

/**
 * An index of an object store: the store's records, read by the index key. Get it with
 * `store.index(name)`. Indexes are created in migrations (`m.store(name).createIndex(...)`).
 *
 * ```ts
 * // The 100 chunks used least recently
 * for await (const key of chunks.index('byLastAccess').keys({ signal })) { … }
 * ```
 *
 * @template S - The store's types
 * @template I - The index's name
 */
export class IndexedDbIndex<S extends IndexedDbStoreSchema, I extends IndexedDbIndexName<S>> extends IndexedDbReader<S, IndexedDbIndexKey<S, I>> {
  /**
   * @param scope Where the requests run
   * @param storeName The object store's name
   * @param name The index's name
   */
  constructor(scope: StoreScope, storeName: string, readonly name: I) {
    super(scope, storeName);
  }

  protected source(store: IDBObjectStore): IDBIndex {
    return store.index(this.name);
  }
}
