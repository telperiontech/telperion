import { EMPTY, catchError, concatMap, filter, from, lastValueFrom, map, mergeMap, scan, startWith, throwError, toArray } from 'rxjs';
import {
  IndexedDb,
  IndexedDbChange,
  IndexedDbClosedError,
  IndexedDbOutdatedError,
  IndexedDbStore,
  IndexedDbUnavailableError,
} from '@telperion/dom-utils/indexed-db';
import { noop } from '@telperion/js-utils/function/noop';
import { fromAbortable } from '@telperion/rx-utils/from-abortable';
import { makeAsyncIterator } from '@telperion/rx-utils/to-async-iteratable';

import { ReactiveStorage, ReactiveStorageChangeEvent } from './reactive-storage';

/** The object store as this class sees it: one record per store name, out-of-line keys */
interface ReactiveIndexedDbRecords {
  key: string;
  value: unknown;
}

/** The constructor's arguments: the app's database and object store, or the name of a database of its own */
type ReactiveIndexedDbArgs = [db: IndexedDb<any>, objectStore: string] | [appName?: string]; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Where the stores are saved, as the constructor arguments name it */
interface ReactiveIndexedDbTarget {
  db: IndexedDb<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  objectStore: string;
  /** Ends what the instance opened itself: closes its own database, leaves the app's one open */
  release: () => void;
}

/**
 * Reactive storage on an IndexedDB object store: each store is one record, keyed by the store name,
 * holding the store's value. Built on {@link IndexedDb} from `@telperion/dom-utils/indexed-db`.
 *
 * - **Its own database:** `new ReactiveIndexedDb('my-app')` opens the database `my-app/reactive-storage`
 *   with the one object store `stores`.
 * - **The app's database:** `new ReactiveIndexedDb(db, 'settings')` uses an object store of a database
 *   the app already declares, next to its other stores (files, caches). The app's migration creates
 *   it with out-of-line keys: `m => m.createStore('settings')`.
 *
 * Values are JSON-like data: every write goes through JSON, as in the other reactive storages.
 * Keep files, `Blob`s and large binary data in {@link IndexedDb} directly, ideally in the same database.
 *
 * - Instances on the same database stay in step: in this tab, in other tabs, frames and workers of
 *   the origin (through `IndexedDb.changes()` and its `BroadcastChannel`). Only writes made through
 *   `IndexedDb` are reported.
 * - Where there is no IndexedDB (server-side rendering, Node, a browser that blocks it) the stores are
 *   empty and writes reject with `IndexedDbUnavailableError`.
 * - When the database is opened with a newer version elsewhere (`db.outdated`), or closed, the
 *   subscribers keep the last values, no more changes arrive and writes reject.
 * - The database opens on first use. A write gives up after a second, as in every reactive storage:
 *   an upgrade that waits for another tab to close an older connection can make the first write
 *   time out. Use the database's `onBlocked` option to ask the user to close that tab.
 *
 * Example usage:
 * ```ts
 * import { ReactiveIndexedDb } from '@telperion/reactive-storage/reactive-indexed-db';
 *
 * const storage = new ReactiveIndexedDb<'settings'>('my-app');
 *
 * storage.get<'light' | 'dark'>('settings', 'theme').subscribe((theme) => console.log(theme));
 *
 * await storage.set('settings', 'theme', 'dark'); // record "settings" = { theme: 'dark' }
 * ```
 *
 * @template S - Store name type: a union of string literals restricts the store names you can use
 */
export class ReactiveIndexedDb<S extends string = string> extends ReactiveStorage<S> {
  /** The object store of the database an instance opens itself */
  static readonly OBJECT_STORE = 'stores';

  /** Whether an error means the database cannot be used (any more): no IndexedDB, a newer version elsewhere, closed */
  static #ended(error: unknown): boolean {
    return [IndexedDbUnavailableError, IndexedDbOutdatedError, IndexedDbClosedError].some((type) => error instanceof type);
  }

  /** The database and object store the constructor arguments name; the short form opens a database of its own */
  static #target(args: ReactiveIndexedDbArgs): ReactiveIndexedDbTarget {
    const [source = 'app', objectStore = ReactiveIndexedDb.OBJECT_STORE] = args as [IndexedDb<any> | string | undefined, string?]; // eslint-disable-line @typescript-eslint/no-explicit-any

    return typeof source === 'string' ? ReactiveIndexedDb.#own(source) : { db: source, objectStore, release: noop };
  }

  static #own(appName: string): ReactiveIndexedDbTarget {
    const objectStore = ReactiveIndexedDb.OBJECT_STORE;
    const db = new IndexedDb(`${appName}/reactive-storage`, { migrations: [(m) => m.createStore(objectStore)] });

    return { db, objectStore, release: () => db.close() };
  }

  /** The store names a change names; `null` for a range delete or `clear()`, which may have removed any of them */
  static #named<S extends string>(change: IndexedDbChange): S[] | null {
    return 'keys' in change ? (change.keys as S[]) : null;
  }

  /** The database the stores are saved in */
  readonly db: IndexedDb<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** The object store the stores are saved in, one record per store */
  readonly objectStore: string;
  readonly #release: () => void;

  get #store(): IndexedDbStore<ReactiveIndexedDbRecords> {
    return this.db.store(this.objectStore);
  }

  /**
   * Every change of a store made by others, read as it is then. It starts with the stores saved
   * when listening began, so that a range delete or `clear()`, which names no keys, re-reads every
   * store seen so far. It ends when the database can no longer be used.
   */
  readonly #changes$ = fromAbortable((signal) => this.db.changes({ signal })).pipe(
    filter(({ store }) => store === this.objectStore),
    map((change) => async () => ReactiveIndexedDb.#named<S>(change)),
    startWith(async () => (await this.#store.getAllKeys()) as S[]),
    // In order: the snapshot first, then each change as it arrived
    concatMap((named) => named()),
    scan(({ known }, named) => {
      const keys = named ?? [...known];

      return { known: new Set([...known, ...keys]), keys };
    }, { known: new Set<S>(), keys: [] as S[] }),
    mergeMap(({ keys }) => keys),
    // Read again, in order: a change can arrive after a newer write of this instance
    concatMap(async (storeName): Promise<ReactiveStorageChangeEvent<S>> => ({ storeName, value: await this.#store.get(storeName) })),
    catchError((error: unknown) => (ReactiveIndexedDb.#ended(error) ? EMPTY : throwError(() => error))),
  );

  /**
   * Uses an object store of a database the app declares. Its migration creates the store with
   * out-of-line keys (`m => m.createStore('settings')`); each store is a record keyed by its name.
   *
   * @param db - The app's database
   * @param objectStore - The object store the stores are saved in
   */
  constructor(db: IndexedDb<any>, objectStore: string); // eslint-disable-line @typescript-eslint/no-explicit-any
  /**
   * Opens a database of its own, `<appName>/reactive-storage`, with the object store `stores`.
   * `destroy()` closes it.
   *
   * @param appName - Names the database. Defaults to `'app'`
   */
  constructor(appName?: string);
  constructor(...args: ReactiveIndexedDbArgs) {
    super();

    const { db, objectStore, release } = ReactiveIndexedDb.#target(args);

    this.db = db;
    this.objectStore = objectStore;
    this.#release = release;
  }

  /** Every store as saved now; none where the database cannot be used */
  protected async [ReactiveStorage.Props.GET_ALL](): Promise<Record<string, unknown>> {
    return await lastValueFrom(from(this.#store.entries()).pipe(
      toArray(),
      map((entries) => Object.fromEntries(entries)),
      catchError((error: unknown) => (ReactiveIndexedDb.#ended(error) ? [{}] : throwError(() => error))),
    ));
  }

  protected async [ReactiveStorage.Props.GET](storeName: S): Promise<unknown> {
    return await this.#store.get(storeName);
  }

  // Prefer an Observable's own async iterator (rxjs 8, or `@telperion/rx-utils/static/async-iterator`)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  protected [ReactiveStorage.Props.CHANGES]: AsyncGenerator<ReactiveStorageChangeEvent<S>> = (this.#changes$ as any)[Symbol.asyncIterator]?.() ?? makeAsyncIterator(this.#changes$);

  protected async [ReactiveStorage.Props.SET](storeName: S, value: unknown): Promise<void> {
    await this.#store.put(value, storeName);
  }

  protected async [ReactiveStorage.Props.REMOVE](storeName: S): Promise<void> {
    await this.#store.delete(storeName);
  }

  /** One name per object store: instances on other object stores, or other databases, write independently */
  protected get [ReactiveStorage.Props.LOCK](): string {
    return `indexeddb/${this.db.name}/${this.objectStore}`;
  }

  /**
   * Stops observing the database, and closes it when this instance opened it (the short form).
   * The app's own database stays open.
   */
  override destroy(): void {
    super.destroy();
    this.#release();
  }
}
