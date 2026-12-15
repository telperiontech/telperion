import { IndexedDbKeyBounds, KeyRange } from './key-range';
import { IdbCompare } from './store-scope';

/**
 * One record a cursor visited: the key it is sorted by (the index key for an index), its primary key
 * and, when values were read, its value
 *
 * @internal
 */
export interface IdbRecord {
  key: IDBValidKey;
  primaryKey: IDBValidKey;
  value: unknown;
}

/**
 * Options of {@link IdbCursor.read}
 *
 * @internal
 */
export interface IdbBatchOptions {
  bounds: IndexedDbKeyBounds;
  direction: IDBCursorDirection;
  /** The last record of the batch before: the batch starts right after it */
  after: IdbRecord | undefined;
  count: number;
  values: boolean;
  cmp: IdbCompare;
}

/**
 * A batch of records, and whether there may be more after it
 *
 * @internal
 */
export interface IdbBatch {
  records: IdbRecord[];
  more: boolean;
}

/**
 * Walks cursors: reads records in batches, and changes or deletes records one by one.
 *
 * @internal
 */
export class IdbCursor {
  /**
   * Reads up to `count` records after `after`, in one request. Called once per batch, each time in a
   * short transaction of its own, so the loop that reads the batches may wait for anything between them.
   *
   * @param source The store or index to read
   * @param options Where to start, how many, and whether to read the values
   * @returns The records, and whether the batch is full (there may be more)
   */
  static read(source: IDBObjectStore | IDBIndex, { bounds, direction, after, count, values, cmp }: IdbBatchOptions): Promise<IdbBatch> {
    const range = KeyRange.fromBounds(IdbCursor.#resume(bounds, direction, after));
    const request = (values ? source.openCursor(range, direction) : source.openKeyCursor(range, direction)) as IDBRequest<IDBCursor | null>;
    const position = IdbCursor.#position(direction, after, cmp);
    // `continuePrimaryKey` jumps over the records of an index key that were read already; stores and unique walks need none
    const jumps = 'objectStore' in source && (direction === 'next' || direction === 'prev');
    const records: IdbRecord[] = [];

    return new Promise<IdbBatch>((resolve, reject) => {
      request.addEventListener('error', () => reject(request.error));
      request.addEventListener('success', () => {
        const cursor = request.result;
        const order = cursor ? position(cursor) : 0;

        if (!cursor) return resolve({ records, more: false });

        if (order < 0 && jumps) return cursor.continuePrimaryKey(after!.key, after!.primaryKey);

        if (order <= 0) return cursor.continue();

        records.push({ key: cursor.key, primaryKey: cursor.primaryKey, value: values ? (cursor as IDBCursorWithValue).value : undefined });

        return records.length < count ? cursor.continue() : resolve({ records, more: true });
      });
    });
  }

  /**
   * Changes or deletes the records of a range one by one, in the transaction of `store`
   *
   * @param store The store
   * @param query The records to visit
   * @param change Gives each record's new value: the value itself keeps it, `undefined` deletes it
   * @returns The keys of the records it replaced and of those it deleted
   */
  static update<T>(store: IDBObjectStore, query: IDBValidKey | IDBKeyRange | null, change: (value: T, key: IDBValidKey) => T | undefined): Promise<{ put: IDBValidKey[]; deleted: IDBValidKey[] }> {
    const request = store.openCursor(query);
    const put: IDBValidKey[] = [];
    const deleted: IDBValidKey[] = [];

    return new Promise((resolve, reject) => {
      request.addEventListener('error', () => reject(request.error));
      request.addEventListener('success', () => {
        const cursor = request.result;

        if (!cursor) return resolve({ put, deleted });

        try {
          const existing = cursor.value;
          const value = change(existing, cursor.primaryKey);

          if (value === undefined) {
            cursor.delete();
            deleted.push(cursor.primaryKey);
          } else if (value !== existing) {
            cursor.update(value);
            put.push(cursor.primaryKey);
          }

          cursor.continue();
        } catch (error) {
          reject(error);
        }
      });
    });
  }

  /**
   * The bounds of the next batch: from the last record read on, inclusive, as the records of that
   * key that were not read yet (in an index) may still follow
   */
  static #resume(bounds: IndexedDbKeyBounds, direction: IDBCursorDirection, after: IdbRecord | undefined): IndexedDbKeyBounds {
    const forward = !direction.startsWith('prev');
    const resumed = forward ? { lower: after?.key, lowerOpen: false } : { upper: after?.key, upperOpen: false };

    return after ? { ...bounds, ...resumed } : bounds;
  }

  /**
   * Where a record is relative to `after` in the walk: positive when it comes after it (to be read),
   * zero for `after` itself, negative when it was read already
   */
  static #position(direction: IDBCursorDirection, after: IdbRecord | undefined, cmp: IdbCompare): (cursor: IDBCursor) => number {
    const sign = direction.startsWith('prev') ? -1 : 1;
    // A unique walk visits each key once: the key alone places a record
    const byPrimaryKey = !direction.endsWith('unique');

    return cursor => after ? sign * (cmp(cursor.key, after.key) || (byPrimaryKey ? cmp(cursor.primaryKey, after.primaryKey) : 0)) : 1;
  }
}
