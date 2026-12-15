import { Observable, Subject, defer, filter, fromEvent, map, merge, mergeMap, scan } from 'rxjs';
import { makeAsyncIterator } from '@telperion/rx-utils/to-async-iteratable';

import { ReactiveStorage, ReactiveStorageChangeEvent } from "./reactive-storage";
import { jsonParse } from './json-parse';
import { MemoryStorage } from './memory-storage';

/**
 * Base class of the Web Storage implementations: saves each store as JSON under `<appName>/<storeName>`
 * in `storage`. Extend it to back a reactive storage with another `Storage` object.
 *
 * Instances on the same `Storage` object observe each other's writes. For `localStorage` and
 * `sessionStorage` that includes other documents: the browser's `storage` event reports what other
 * tabs and frames wrote, whether through this library or not.
 *
 * @template S - Store name type
 */
export abstract class AbstractReactiveWebStorage<S extends string = string> extends ReactiveStorage<S> {
  /** Per Storage object, the keys written through the instances of this context: no `storage` event reaches the document that wrote */
  static readonly #written = new WeakMap<Storage, Subject<string>>();

  /** A stored string as its value; `undefined` for a missing key (`null`) or text that is not JSON */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static #parse(string: string | null): any {
    return jsonParse(string ?? '');
  }

  /** The keys written to `storage` through the instances of this context */
  static #writtenTo(storage: Storage): Subject<string> {
    const written = AbstractReactiveWebStorage.#written.get(storage) ?? new Subject<string>();

    AbstractReactiveWebStorage.#written.set(storage, written);

    return written;
  }

  /**
   * The keys of `storage` that other documents (tabs, windows, frames) changed, from the browser's
   * `storage` event; `null` when one of them cleared the storage. Nothing where there is no window.
   */
  static #changedElsewhere(storage: Storage): Observable<string | null> {
    const window: EventTarget = (globalThis as { window?: Window }).window ?? new EventTarget();

    return fromEvent<StorageEvent>(window, 'storage').pipe(
      filter((event) => event.storageArea === storage),
      map((event) => event.key),
    );
  }

  /**
   * The browser's `localStorage` or `sessionStorage`, or a new {@link MemoryStorage} where there is
   * none (server-side rendering, Node) or it is blocked (reading it throws, e.g. in a sandboxed iframe).
   *
   * @param name - Which browser storage
   */
  protected static globalStorage(name: 'localStorage' | 'sessionStorage'): Storage {
    try {
      return (globalThis as { window?: Window }).window?.[name] ?? new MemoryStorage();
    } catch {
      return new MemoryStorage();
    }
  }

  protected abstract readonly appName: string;
  /** The Web Storage object the stores are saved in */
  abstract readonly storage: Storage;

  get #prefix(): string {
    return `${this.appName}/`;
  }

  /** The keys of this app's stores that are in the storage now */
  get #keys(): string[] {
    // Through the Storage interface, so custom Storage implementations are read too
    return Array.from({ length: this.storage.length }, (_, index) => this.storage.key(index))
      .filter((key): key is string => !!key && this.#isStoreKey(key));
  }

  #isStoreKey(key: string): boolean {
    return key.startsWith(this.#prefix) && key.length > this.#prefix.length;
  }

  #storeName(key: string): S {
    return key.slice(this.#prefix.length) as S;
  }

  #read(key: string): unknown {
    return AbstractReactiveWebStorage.#parse(this.storage.getItem(key));
  }

  /** Every change of a store: written here or in another document, read from the storage as it is then */
  readonly #changes$ = defer(() => merge(
    AbstractReactiveWebStorage.#writtenTo(this.storage),
    AbstractReactiveWebStorage.#changedElsewhere(this.storage),
  ).pipe(
    // A cleared storage names no key: every key seen so far may be gone
    scan(({ known }, key) => {
      const keys = [key ?? [...known]].flat();

      return { known: new Set([...known, ...keys]), keys };
    }, { known: new Set(this.#keys), keys: [] as string[] }),
    mergeMap(({ keys }) => keys),
    filter((key) => this.#isStoreKey(key)),
    map((key): ReactiveStorageChangeEvent<S> => ({ storeName: this.#storeName(key), value: this.#read(key) })),
  ));

  protected async [ReactiveStorage.Props.GET_ALL]() {
    return Object.fromEntries(this.#keys.map((key) => [this.#storeName(key), this.#read(key)]));
  }

  protected async [ReactiveStorage.Props.GET](storeName: S) {
    return this.#read(`${this.#prefix}${storeName}`);
  }

  // Prefer an Observable's own async iterator (rxjs 8, or `@telperion/rx-utils/static/async-iterator`)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  protected [ReactiveStorage.Props.CHANGES]: AsyncGenerator<ReactiveStorageChangeEvent<S>> = (this.#changes$ as any)[Symbol.asyncIterator]?.() ?? makeAsyncIterator(this.#changes$);

  protected async [ReactiveStorage.Props.SET](storeName: S, value: unknown) {
    this.#write(`${this.#prefix}${storeName}`, () => this.storage.setItem(`${this.#prefix}${storeName}`, JSON.stringify(value)));
  }

  protected async [ReactiveStorage.Props.REMOVE](storeName: S) {
    this.#write(`${this.#prefix}${storeName}`, () => this.storage.removeItem(`${this.#prefix}${storeName}`));
  }

  /** One name for every Web Storage: local and session stores of an app are rarely written together, and waiting is harmless */
  protected get [ReactiveStorage.Props.LOCK]() {
    return `web/${this.appName}`;
  }

  /** Writes to the storage and tells the instances of this context which key changed */
  #write(key: string, write: () => void): void {
    write();
    AbstractReactiveWebStorage.#writtenTo(this.storage).next(key);
  }
}

/**
 * Reactive storage on any `Storage` object you pass in: `localStorage`, `sessionStorage`, or your own
 * implementation of the Web Storage interface (an in-memory one for tests or server rendering, say).
 *
 * Keys are those of {@link ReactiveWebLocalStorage}: `<appName>/<storeName>`.
 *
 * Example usage:
 * ```ts
 * import { ReactiveWebStorage } from '@telperion/reactive-storage/reactive-web-storage';
 *
 * const storage = new ReactiveWebStorage(window.localStorage, 'my-app');
 * ```
 *
 * @template S - Store name type: a union of string literals restricts the store names you can use
 */
export class ReactiveWebStorage<S extends string = string> extends AbstractReactiveWebStorage<S> {
  /**
   * @param storage - Web Storage object to save the stores in
   * @param appName - Namespace of this app's keys: each store is saved under `<appName>/<storeName>`. Defaults to `'app'`
   */
  constructor(
    override readonly storage: Storage,
    override readonly appName = 'app',
  ) {
    super();
  }
}
