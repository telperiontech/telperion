import { compact } from '@telperion/js-utils/array/compact';
import { untilAborted } from '@telperion/js-utils/promise/until-aborted';

import { IndexedDbChange, IndexedDbChangesOptions } from './change';
import { IdbChangeChannel } from './change-channel';
import { IndexedDbClosedError, IndexedDbOutdatedError, IndexedDbUnavailableError } from './errors';
import { IdbOpen } from './open';
import { IndexedDbOptions, IndexedDbTransactionOptions } from './options';
import { IndexedDbSchema } from './schema';
import { IndexedDbStore } from './store';
import { IdbCompare, StoreScopes } from './store-scope';
import { IndexedDbTransaction } from './transaction';

/**
 * An IndexedDB database with promises and `for await`: object stores and indexes with reads, writes
 * and batched iterations, transactions over several stores, migrations as an append-only list, and
 * the changes of every tab of the origin.
 *
 * - The database opens on first use and stays open. Opening fails with {@link IndexedDbUnavailableError}
 *   where there is no IndexedDB or the browser blocks it, and with {@link IndexedDbMigrationError} when
 *   a migration step throws (the database keeps its old version).
 * - When another tab (or a newer release) opens the database with a newer version, this instance
 *   closes it at once so the upgrade can go on: `outdated` resolves and every later call rejects with
 *   {@link IndexedDbOutdatedError}. Tell the user to reload, or carry on without the database.
 * - It touches neither `window` nor `document`: it runs in windows, workers and service workers.
 *
 * ```ts
 * import { IndexedDb, KeyRange } from '@telperion/dom-utils/indexed-db';
 *
 * interface AppDb {
 *   todos: { key: number; value: { id?: number; title: string; done: boolean }; indexes: { byDone: number } };
 * }
 *
 * const db = new IndexedDb<AppDb>('my-app', {
 *   migrations: [
 *     m => m.createStore('todos', { keyPath: 'id', autoIncrement: true }),
 *     m => m.store('todos').createIndex('byDone', 'done'),
 *   ],
 * });
 *
 * const todos = db.store('todos');
 * const id = await todos.put({ title: 'Write docs', done: false });
 *
 * for await (const todo of todos.values({ signal })) { â€¦ }
 * for await (const change of db.changes({ signal })) { â€¦ } // what other tabs changed
 * ```
 *
 * @template Schema - The types of the object stores, by name; describe the current version
 */
export class IndexedDb<Schema extends IndexedDbSchema<Schema> = IndexedDbSchema> {
  /** The database's version: the number of migration steps */
  readonly version: number;

  /** Ends with the instance: `close()`, a newer version elsewhere, the browser closing the database, or a failed open */
  readonly #lifetime = new AbortController();
  readonly #options: IndexedDbOptions;
  readonly #channel: IdbChangeChannel;
  #opened: Promise<IDBDatabase> | undefined;

  /**
   * Resolves when the database was opened with a newer version elsewhere (another tab, a newer
   * release): this instance closed it and can no longer be used. Never resolves otherwise.
   *
   * ```ts
   * db.outdated.then(() => showReloadNotice());
   * ```
   */
  readonly outdated: Promise<void> = new Promise(resolve => this.#lifetime.signal.addEventListener('abort', () => {
    if (this.#lifetime.signal.reason instanceof IndexedDbOutdatedError) resolve();
  }, { once: true }));

  /**
   * @param name The database's name, unique in the origin
   * @param options The migration list and the IndexedDB to use
   */
  constructor(readonly name: string, options: IndexedDbOptions) {
    this.#options = options;
    this.version = options.migrations.length;
    this.#channel = new IdbChangeChannel(name);
    this.#lifetime.signal.addEventListener('abort', () => void this.#opened?.then(database => database.close(), () => undefined), { once: true });
  }

  /**
   * One of the object stores
   *
   * @param name The store's name
   * @param options How durable its writes must be
   */
  store<N extends keyof Schema & string>(name: N, { durability = this.#options.durability }: IndexedDbTransactionOptions = {}): IndexedDbStore<Schema[N]> {
    return new IndexedDbStore<Schema[N]>(StoreScopes.own(() => this.#database(), durability, changes => this.#channel.announce(changes), this.#cmp), name);
  }

  /**
   * Runs work over several stores in one transaction: its reads see one snapshot, and its writes are
   * kept together or, when the body throws, not at all. Resolves once the transaction committed.
   *
   * The body may only wait for the transaction's own requests: see {@link IndexedDbTransaction}.
   *
   * ```ts
   * await db.transaction(['chunks', 'manifests'], 'readwrite', async tx => {
   *   const manifest = await tx.store('manifests').get(contentId);
   *   await tx.store('chunks').putAll(chunks);
   *   await tx.store('manifests').put({ ...manifest, complete: true });
   * });
   * ```
   *
   * @param stores The stores it covers
   * @param mode `readonly` or `readwrite`
   * @param body Makes the requests, through `tx.store(name)`
   * @param options How durable its writes must be
   * @returns The body's result
   */
  async transaction<Names extends keyof Schema & string, R>(
    stores: readonly Names[],
    mode: IDBTransactionMode,
    body: (transaction: IndexedDbTransaction<Schema, Names>) => R | Promise<R>,
    { durability = this.#options.durability }: IndexedDbTransactionOptions = {},
  ): Promise<R> {
    const transaction = (await this.#database()).transaction([...stores], mode, { durability });

    return StoreScopes.settle(transaction, changes => this.#channel.announce(changes), (_, report) =>
      body(new IndexedDbTransaction<Schema, Names>(transaction, StoreScopes.bound(transaction, report, this.#cmp))),
    );
  }

  /**
   * Iterates the changes of the database's records with `for await`, as their transactions commit:
   * those of other instances of the same database in this tab, other tabs, frames and workers of the
   * origin, and with `own` this instance's too. Changes name keys, not values: read what you need.
   *
   * Only writes through this class are reported, and not those of migrations. The iteration ends
   * when `signal` aborts, on `break` or `return()`, and when the instance closes.
   *
   * @param options The signal that ends it, and whether to include this instance's own changes
   */
  changes({ signal, own }: IndexedDbChangesOptions = {}): AsyncGenerator<IndexedDbChange, void, undefined> {
    return this.#channel.listen({ signal: AbortSignal.any(compact([signal, this.#lifetime.signal])), own });
  }

  /**
   * Closes the database: later calls reject with {@link IndexedDbClosedError}, and `changes()` iterations end
   */
  close(): void {
    this.#lifetime.abort(new IndexedDbClosedError());
  }

  readonly #cmp: IdbCompare = (first, second) => this.#factory().cmp(first, second);

  #factory(): IDBFactory {
    return this.#options.factory ?? globalThis.indexedDB;
  }

  /** The connection, opened on first use; once the instance ended, the reason it ended */
  async #database(): Promise<IDBDatabase> {
    const { signal } = this.#lifetime;

    signal.throwIfAborted();

    const opened = await untilAborted(this.#connection(), signal);

    signal.throwIfAborted();

    return opened!.value;
  }

  #connection(): Promise<IDBDatabase> {
    return this.#opened ??= IdbOpen.open(this.name, this.#options, () => this.#factory()).then(
      database => this.#watch(database),
      error => Promise.reject((this.#lifetime.abort(error), error)),
    );
  }

  /** Ends the instance when the connection must not be used any more */
  #watch(database: IDBDatabase): IDBDatabase {
    const { signal } = this.#lifetime;

    database.addEventListener('versionchange', () => this.#lifetime.abort(new IndexedDbOutdatedError()), { signal });
    database.addEventListener('close', () => this.#lifetime.abort(new IndexedDbUnavailableError()), { signal });

    return database;
  }
}
