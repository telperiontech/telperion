/* eslint-disable @typescript-eslint/no-explicit-any */

import { Observable, Subject, combineLatest, distinctUntilChanged, filter, firstValueFrom, from, map, merge, startWith, switchMap } from "rxjs";
import { compact } from "@telperion/js-utils/array/compact";
import { compact as compactObject } from "@telperion/js-utils/object/compact";
import { deepFreeze } from "@telperion/js-utils/object/deep-freeze";
import { jsonEqual } from "@telperion/js-utils/object/json-equal";
import { fromMaybeAsync, type MaybeAsync } from "@telperion/rx-utils/from-maybe-async";
import { shareLast } from "@telperion/rx-utils/operators/share-last";
import { FifoPromise } from "@telperion/ts-utils/fifo-promise";

const GET_ALL = Symbol('Reactive Storage Get All');
const GET = Symbol('Reactive Storage Get');
const LOCK = Symbol('Reactive Storage Lock');
const CHANGES = Symbol('Reactive Storage Changes');
const SET = Symbol('Reactive Storage Set');
const REMOVE = Symbol('Reactive Storage Remove');

/**
 * A change to one store, as a storage implementation reports it to {@link ReactiveStorage}.
 * `value` is the store's new content, or `undefined` when the store was removed.
 *
 * @template S - Store name type
 */
export interface ReactiveStorageChangeEvent<S = string> {
  storeName: S;
  value: any;
}

/**
 * A store as it is at one moment, read by key path: what {@link ReactiveStorage.lookup} emits.
 * The empty key (default) reads the whole store; a path that does not exist reads `undefined`.
 */
export type ReactiveStorageLookup = <T = any>(key?: string) => T;

/** The part of the Web Locks API the storages use: one task at a time per lock name, across tabs and frames */
interface StorageLocks {
  request<T>(name: string, task: () => Promise<T>): Promise<T>;
}

/**
 * Abstract base class of every reactive storage: the shared `get`/`set`/`patch`/`delete`/`push`/`drop` API.
 *
 * Data is organised in named **stores**: one JSON value per store name (one localStorage key, one cookie).
 * Read and write inside a store with a dot-separated **key path** (`'profile.name'`); an empty key
 * means the whole store.
 *
 * - `get()` returns an Observable that emits the current value right away and again whenever it changes.
 *   Repeats of the same value (`===`) are skipped, so a primitive at a path emits only when it changes.
 *   The key can be an Observable: every value then belongs to the latest key, never to an earlier one.
 * - `lookup()` emits the store itself as a function that reads it by key, for code that brings the key
 *   from another reactive system (an Angular signal, say) and must pair each key with its value at once.
 * - Emitted values are deep-frozen: copy them before changing them.
 * - Writes return a Promise that resolves once subscribers have been notified. Writes from every
 *   storage instance run one at a time, first in first out; one that takes longer than a second
 *   is rejected with a `TimeoutError`.
 * - Instances on the same data stay in step, in the same page and across tabs, windows and frames:
 *   each observes the writes of the others. How far that reaches is up to the storage, see its class.
 * - A write reads the store as it is saved at that moment and holds a Web Lock (`navigator.locks`)
 *   on it meanwhile, so writes from several tabs to one store follow each other and none is lost.
 *   Where there are no Web Locks (Node, pages that are not a secure context) only the writes of
 *   the same page are kept apart.
 *
 * Example usage:
 * ```ts
 * import { ReactiveWebLocalStorage } from '@telperion/reactive-storage/reactive-web-local-storage';
 *
 * const storage = new ReactiveWebLocalStorage<'user' | 'settings'>('my-app');
 *
 * storage.get<string>('user', 'profile.name').subscribe((name) => console.log(name));
 * // undefined
 *
 * await storage.set('user', 'profile.name', 'Ada');
 * // Ada
 * ```
 *
 * @template S - Store name type: a union of string literals restricts the store names you can use
 */
export abstract class ReactiveStorage<S extends string = string> {
  private static FifoGroup = Symbol();
  private static extractData<T = any>(data: any, prop: string = null!): T {
    if (!prop) return data;

    const fragments = compact(prop.split('.'));
    let value = data;

    do {
      try {
        value = value[fragments[0]];
      } catch {
        return undefined!;
      }

      fragments.shift();
    } while (fragments.length);

    return value;
  }

  static Props = { GET_ALL, GET, CHANGES, SET, REMOVE, LOCK } as const;

  /**
   * The Web Locks of this context, or, where there are none (Node, pages that are not a secure
   * context), locks that run the task at once: the writes of one context are already queued.
   */
  static get #locks(): StorageLocks {
    return (globalThis as { navigator?: { locks?: StorageLocks } }).navigator?.locks ?? { request: async (_name, task) => await task() };
  }

  /** Every store as it is saved now, by store name */
  protected abstract [GET_ALL](): Promise<any>;
  /** One store as it is saved now, `undefined` when there is none */
  protected abstract [GET](store: S): Promise<any>;
  /**
   * Changes of the saved stores this instance did not make itself: by other instances, other tabs
   * and frames, anything else writing to the storage. Reporting a change twice, or one that
   * changed nothing, is fine: values equal to the known ones are skipped.
   */
  protected abstract [CHANGES]: AsyncGenerator<ReactiveStorageChangeEvent<S>>;
  protected abstract [SET](store: S, value: any): Promise<void>;
  protected abstract [REMOVE](store: S): Promise<void>;
  /**
   * Names the data this instance writes to, e.g. `web/my-app`: instances with the same name, in
   * any tab or frame of the origin, write to a store one after the other.
   */
  protected abstract readonly [LOCK]: string;

  #_stream$: Observable<Readonly<Record<S, any>>> = null!;

  /** Each store as a write of this instance found or left it: the instance needs no event to learn of its own writes */
  readonly #written$ = new Subject<ReactiveStorageChangeEvent<S>>();

  #initializeStream() {
    this.#_stream$ = from(this[GET_ALL]()).pipe(
      switchMap(data => {
        data ??= {};

        return merge(from(this[CHANGES]), this.#written$).pipe(
          // The same change can arrive more than once (own write and its event, a re-read): once is enough
          filter(({ storeName, value }) => !jsonEqual(data[storeName], value)),
          map(({ storeName, value }) => {
            if (value === undefined) delete data[storeName];
            else data[storeName] = value;

            return deepFreeze({ ...data });
          }),
          startWith(deepFreeze({ ...data }))
        );
      }),
      shareLast()
    );
  }

  get #stream$() {
    if (!this.#_stream$) this.#initializeStream();

    return this.#_stream$;
  }

  /**
   * Observable of a store, or of one value inside it, that emits the current value and then every change.
   *
   * The value is `undefined` while the store or path does not exist. Emitted values are deep-frozen.
   * The key can change over time: given as an Observable, the value follows its latest key, and no
   * value of an earlier key is emitted after a new key has arrived.
   *
   * Example usage:
   * ```ts
   * storage.get('user').subscribe((user) => console.log(user));           // whole store
   * storage.get<string>('user', 'profile.name').subscribe(console.log); // one value
   * storage.get<string>('device', userId$).subscribe(console.log);      // the value of each user id
   * ```
   *
   * @template T - Type of the value at `key`
   * @param storeName - Store to read
   * @param key - Dot-separated path inside the store, or a Promise or Observable of it; empty (default) for the whole store
   * @returns Observable of the value, which never completes
   */
  get<T = Record<string, any>>(storeName: S, key: MaybeAsync<string> = ''): Observable<T> {
    return combineLatest([this.lookup(storeName), fromMaybeAsync(key)]).pipe(
      map(([read, path]) => read<T>(path)),
      distinctUntilChanged()
    );
  }

  /**
   * Observable of a store as a function that reads it by key path: it emits the store as it is now,
   * and again whenever the store changes (changes of other stores do not emit).
   *
   * Reading a key from the latest function gives what {@link get} gives for that key at that moment.
   * Use it where the key comes from somewhere else and each key must be read at once, synchronously:
   * subscribe once, keep the latest function, and call it with the current key. The key never has to
   * wait for a new subscription.
   *
   * Example usage:
   * ```ts
   * storage.lookup('device').subscribe((read) => console.log(read<string>('alice.id')));
   *
   * // Angular: the key is a signal, the value follows it in the same computation
   * const read = toSignal(storage.lookup('device'), { initialValue: () => undefined });
   * const id = computed(() => read()<string>(`${userId()}.id`));
   * ```
   *
   * @param storeName - Store to read
   * @returns Observable of the store's lookup function, which never completes
   */
  lookup(storeName: S): Observable<ReactiveStorageLookup> {
    return this.#stream$.pipe(
      map((allData) => allData[storeName]),
      distinctUntilChanged(),
      // The store by name first: store names may contain dots, key paths are split on them
      map((store): ReactiveStorageLookup => (key = '') => ReactiveStorage.extractData(store, key))
    );
  }

  /** A value as it is stored: through JSON, so `undefined` properties and non-JSON values are dropped */
  private static asStored<T>(value: T): T {
    return value === undefined ? undefined! : JSON.parse(JSON.stringify(value));
  }

  /** `value` when it is a plain object, an empty one otherwise: what `patch` merges into */
  private static asRecord(value: unknown): Record<string, any> {
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};
  }

  /** `value` without its first item that matches; `value` as it is when it is no array or nothing matches */
  private static withoutFirst(value: unknown, matches: (item: unknown) => boolean): unknown {
    const items = Array.isArray(value) ? value : [];
    const index = items.findIndex(matches);

    return index < 0 ? value : items.filter((_, position) => position !== index);
  }

  /**
   * A copy of `node` with `value` at `paths`, creating missing parents; `undefined` removes the
   * property. With no paths, `value` itself: the whole store is replaced. Removing below a
   * missing parent leaves `node` as it is, so no empty parents are created for nothing.
   */
  private static withValue(node: any, [path, ...rest]: string[], value: any): any {
    if (path === undefined) return value;

    const isParent = typeof node === 'object' && node !== null;
    const copy = Array.isArray(node) ? [...node] : isParent ? { ...node } : {};
    const child = ReactiveStorage.withValue(copy[path], rest, value);

    if (child === undefined && !isParent) return node;

    if (child === undefined) delete copy[path];
    else copy[path] = child;

    return copy;
  }

  /**
   * The one way a store is written: under the store's lock, read it as it is saved now, put
   * `change(value at key)` at `key`, save it when that changed it, and tell the subscribers.
   */
  async #update(storeName: S, key: string, change: (existing: any) => any): Promise<void> {
    // Listening before the write, so the subscribers hear of it
    await firstValueFrom(this.#stream$);

    await ReactiveStorage.#locks.request(`@telperion/reactive-storage/${this[LOCK]}/${storeName}`, async () => {
      // As saved, not as last observed: another tab may have written since
      const store = await this[GET](storeName);
      const newStore = ReactiveStorage.asStored(
        ReactiveStorage.withValue(store, compact(key.split('.')), change(ReactiveStorage.extractData(store, key)))
      );

      // A write that changes nothing is not made: it would cost quota, or renew a cookie
      if (!jsonEqual(newStore, store)) await (newStore === undefined ? this[REMOVE](storeName) : this[SET](storeName, newStore));

      // Still inside the lock, so nothing newer can have been saved yet
      this.#written$.next({ storeName, value: newStore });
    });
  }

  /**
   * Stops observing the storage: removes its event listeners and timers. Call it when the instance
   * is no longer used. Subscribers get no more values, and writes made afterwards are not emitted.
   */
  destroy(): void {
    void this[CHANGES].return(undefined);
    this.#written$.complete();
  }

  /**
   * Writes a value at a path, replacing what was there and creating missing parent objects.
   *
   * The value is stored as JSON, so it must be JSON-serializable. Passing `undefined` removes
   * the property (or, with an empty key, the whole store).
   * A write that would leave the store as it is (compared as JSON) resolves at once and emits nothing.
   *
   * Example usage:
   * ```ts
   * await storage.set('user', '', { name: 'Ada' });          // whole store
   * await storage.set('user', 'profile.theme', 'dark');     // { name: 'Ada', profile: { theme: 'dark' } }
   * ```
   *
   * @param storeName - Store to write
   * @param key - Dot-separated path inside the store; empty for the whole store
   * @param value - New value; `undefined` removes it
   * @returns Resolves once subscribers have received the new value
   */
  @FifoPromise({ group: ReactiveStorage.FifoGroup, timeout: 1000 })
  async set(storeName: S, key: string, value: any): Promise<void> {
    return await this.#update(storeName, key, () => value);
  }

  /**
   * Merges the properties of an object into the object at a path (one level deep, like `Object.assign`).
   *
   * Properties of `value` that are `null` or `undefined` are skipped, so they never erase stored ones;
   * use `delete` for that. When there is no object at the path yet, `value` starts a new one.
   *
   * Example usage:
   * ```ts
   * await storage.set('user', '', { name: 'Ada', age: 36 });
   * await storage.patch('user', '', { age: 37, email: 'ada@example.com' });
   * // { name: 'Ada', age: 37, email: 'ada@example.com' }
   * ```
   *
   * @param storeName - Store to change
   * @param key - Dot-separated path of the object inside the store; empty for the whole store
   * @param value - Properties to merge in
   * @returns Resolves once subscribers have been notified
   */
  @FifoPromise({ group: ReactiveStorage.FifoGroup, timeout: 1000 })
  async patch(storeName: S, key: string, value: Record<string, any>): Promise<void> {
    await this.#update(storeName, key, (existing) => ({ ...ReactiveStorage.asRecord(existing), ...compactObject(value) }));
  }

  /**
   * Removes a value at a path, or the whole store. Same as `set(storeName, key, undefined)`.
   *
   * Example usage:
   * ```ts
   * await storage.delete('user', 'profile.theme'); // one property
   * await storage.delete('user');                  // the whole store
   * ```
   *
   * @param storeName - Store to change
   * @param key - Dot-separated path inside the store; empty (default) removes the whole store
   * @returns Resolves once subscribers have been notified
   */
  @FifoPromise({ group: ReactiveStorage.FifoGroup, timeout: 1000 })
  async delete(storeName: S, key = ''): Promise<void> {
    return await this.#update(storeName, key, () => undefined);
  }

  /**
   * Appends values to the array at a path, creating the array when there is none.
   *
   * Example usage:
   * ```ts
   * await storage.push('todos', 'items', 'Buy milk', 'Walk the dog');
   * ```
   *
   * @param storeName - Store to change
   * @param key - Dot-separated path of the array inside the store
   * @param values - Values to append
   * @returns Resolves once subscribers have been notified
   */
  @FifoPromise({ group: ReactiveStorage.FifoGroup, timeout: 1000 })
  async push(storeName: S, key: string, ...values: any[]): Promise<void> {
    await this.#update(storeName, key, (existing) => [...(existing ?? []), ...values]);
  }

  /**
   * Removes the first item of the array at a path that equals `value`.
   *
   * Items are compared by content, as JSON: objects match when they have the same properties and
   * values, in any order. Nothing happens when there is no array at the path or no item matches.
   *
   * Example usage:
   * ```ts
   * await storage.set('todos', 'items', [{ id: 1, text: 'Buy milk' }, { id: 2, text: 'Walk the dog' }]);
   * await storage.drop('todos', 'items', { id: 1, text: 'Buy milk' });
   * // [{ id: 2, text: 'Walk the dog' }]
   * ```
   *
   * @param storeName - Store to change
   * @param key - Dot-separated path of the array inside the store
   * @param value - Item to remove
   * @returns Resolves once subscribers have been notified
   */
  @FifoPromise({ group: ReactiveStorage.FifoGroup, timeout: 1000 })
  async drop(storeName: S, key: string, value: any): Promise<void> {
    // Compare with the value as it would be stored (e.g. without `undefined` properties)
    const stored = ReactiveStorage.asStored(value);

    await this.#update(storeName, key, (existing) => ReactiveStorage.withoutFirst(existing, (item) => jsonEqual(item, stored)));
  }
}
