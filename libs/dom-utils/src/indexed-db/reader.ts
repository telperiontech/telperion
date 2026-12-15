import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { untilAborted } from '@telperion/js-utils/promise/until-aborted';

import { IdbBatch, IdbCursor, IdbRecord } from './cursor';
import { IdbEvents } from './idb-events';
import { IndexedDbQuery, KeyRange } from './key-range';
import { IndexedDbStoreSchema } from './schema';
import { StoreScope } from './store-scope';

/**
 * Options of the iterations of a store or an index (`values()`, `keys()`, `entries()`)
 *
 * @template K - The key the store or index sorts by
 */
export interface IndexedDbIterateOptions<K extends IDBValidKey = IDBValidKey> {
  /** The records to visit: one key, a range, or every record (default) */
  query?: IndexedDbQuery<K>;

  /**
   * The order: `next` (ascending, default), `prev` (descending), or `nextunique` / `prevunique` to
   * visit only the first record of each key of an index
   */
  direction?: IDBCursorDirection;

  /**
   * How many records each read fetches. Lower it for large records such as files read as
   * `ArrayBuffer`s, which are held in memory until they are yielded (a `Blob` is not).
   *
   * @default 100
   */
  batchSize?: number;

  /** Ends the iteration when aborted, even while a batch is being read */
  signal?: AbortSignal;
}

/**
 * The reads a store and its indexes share: single records, counts, and iterations in batches.
 *
 * The iterations read `batchSize` records at a time, each batch in a short transaction of its own,
 * so the loop may wait for anything between records (network, timers) without the transaction ending
 * under it. The price: a long walk is not one snapshot, as other writes can land between batches.
 * Read inside `db.transaction(...)` for one snapshot. Every record is visited at most once.
 *
 * @template S - The store's types
 * @template K - The key the store or index sorts by
 */
export abstract class IndexedDbReader<S extends IndexedDbStoreSchema, K extends IDBValidKey> {
  static readonly #BATCH_SIZE = 100;

  /**
   * @param scope Where the requests run
   * @param storeName The object store's name
   */
  protected constructor(protected readonly scope: StoreScope, readonly storeName: string) {}

  /** What the reads read: the store itself, or one of its indexes */
  protected abstract source(store: IDBObjectStore): IDBObjectStore | IDBIndex;

  /**
   * The first record of a key or range
   *
   * @param query A key or a range
   * @returns Its value, `undefined` when there is none
   */
  get(query: K | IDBKeyRange): Promise<S['value'] | undefined> {
    return this.#request(source => source.get(query));
  }

  /**
   * The primary key of the first record of a key or range
   *
   * @param query A key or a range
   * @returns Its primary key, `undefined` when there is none
   */
  getKey(query: K | IDBKeyRange): Promise<S['key'] | undefined> {
    return this.#request(source => source.getKey(query)) as Promise<S['key'] | undefined>;
  }

  /**
   * The records of a key or range, at once. Prefer {@link values} for many or large records.
   *
   * @param query A key, a range, or every record (default)
   * @param count At most this many
   */
  getAll(query?: IndexedDbQuery<K>, count?: number): Promise<S['value'][]> {
    return this.#request(source => source.getAll(query, count));
  }

  /**
   * The primary keys of a key or range, at once, without reading the values
   *
   * @param query A key, a range, or every record (default)
   * @param count At most this many
   */
  getAllKeys(query?: IndexedDbQuery<K>, count?: number): Promise<S['key'][]> {
    return this.#request(source => source.getAllKeys(query, count)) as Promise<S['key'][]>;
  }

  /**
   * How many records a key or range has
   *
   * @param query A key, a range, or every record (default)
   */
  count(query?: IndexedDbQuery<K>): Promise<number> {
    return this.#request(source => source.count(query));
  }

  /**
   * Iterates the values with `for await`, in batches
   *
   * ```ts
   * for await (const chunk of chunks.values({ query: KeyRange.prefix(['video-1']), batchSize: 1, signal })) {
   *   await send(chunk.data); // may wait for anything
   * }
   * ```
   *
   * @param options Which records, in which order, how many per batch, and the signal that ends it
   */
  values(options: IndexedDbIterateOptions<K> = {}): AsyncGenerator<S['value'], void, undefined> {
    return this.#iterate(options, true, record => record.value as S['value']);
  }

  /**
   * Iterates the primary keys with `for await`, in batches, without reading the values
   *
   * @param options Which records, in which order, how many per batch, and the signal that ends it
   */
  keys(options: IndexedDbIterateOptions<K> = {}): AsyncGenerator<S['key'], void, undefined> {
    return this.#iterate(options, false, record => record.primaryKey as S['key']);
  }

  /**
   * Iterates `[primaryKey, value]` pairs with `for await`, in batches
   *
   * @param options Which records, in which order, how many per batch, and the signal that ends it
   */
  entries(options: IndexedDbIterateOptions<K> = {}): AsyncGenerator<[S['key'], S['value']], void, undefined> {
    return this.#iterate(options, true, record => [record.primaryKey as S['key'], record.value as S['value']]);
  }

  #request<T>(request: (source: IDBObjectStore | IDBIndex) => IDBRequest<T>): Promise<T> {
    return this.scope.run(this.storeName, 'readonly', store => IdbEvents.result(request(this.source(store))));
  }

  #iterate<T>({ query, direction = 'next', batchSize = IndexedDbReader.#BATCH_SIZE, signal }: IndexedDbIterateOptions<K>, values: boolean, pick: (record: IdbRecord) => T): AsyncGenerator<T, void, undefined> {
    const bounds = KeyRange.bounds(query);
    const { cmp } = this.scope;
    const read = async (after: IdbRecord | undefined, ended: AbortSignal): Promise<IdbBatch | null> => {
      const batch = this.scope.run(this.storeName, 'readonly', store => IdbCursor.read(this.source(store), { bounds, direction, after, count: batchSize, values, cmp }));

      return (await untilAborted(batch, ended))?.value ?? null;
    };

    return abortableGenerator(signal, async function* (ended) {
      for (let batch = await read(undefined, ended); batch; batch = batch.more ? await read(batch.records.at(-1), ended) : null) {
        yield* IndexedDbReader.#until(batch.records.map(pick), ended);
      }
    });
  }

  /** The items while the signal has not aborted: a batch read already stops at once, not at its end */
  static *#until<T>(items: readonly T[], signal: AbortSignal): Generator<T, void, undefined> {
    for (const item of items) {
      if (signal.aborted) return;

      yield item;
    }
  }
}
