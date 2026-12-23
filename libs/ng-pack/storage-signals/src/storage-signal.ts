import { ReactiveStorage, type ReactiveStorageLookup } from '@telperion/reactive-storage';
import { computed, Signal, WritableSignal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";

/** What a storage signal reads before the storage has answered: nothing, whatever the key */
const NOTHING_STORED: ReactiveStorageLookup = () => undefined!;

/**
 * A specialized writable signal interface for browser storage that extends Angular's WritableSignal
 * with storage-specific operations.
 *
 * @template T - The type of value stored in the storage signal
 *
 * @remarks
 * StorageSignal combines Angular's signal reactivity with browser storage persistence.
 * It supports standard signal operations (get, set, update) plus a delete operation to remove
 * the stored value.
 *
 * Writes are asynchronous: right after `set`, `update` or `delete` the signal still reads the old
 * value. Each returns a promise that resolves once the value is stored and the signal reads it, and
 * rejects when the write failed. Wait for it before anything that reads the new value, such as a
 * navigation to a guarded page.
 *
 * The signal value is always `T | null | undefined` because:
 * - `null` indicates the key exists but has no value
 * - `undefined` indicates the key doesn't exist in storage
 *
 * @example
 * ```typescript
 * // Type-safe signal for user preferences
 * const theme: StorageSignal<string> = localStorageSignal('settings', 'theme');
 *
 * // Read value (returns string | null | undefined)
 * const currentTheme = theme();
 *
 * // Set new value
 * theme.set('dark');
 *
 * // Update based on current value
 * theme.update(current => current === 'dark' ? 'light' : 'dark');
 *
 * // Delete from storage
 * theme.delete();
 * ```
 *
 * @see {@link WritableSignal}
 * @public
 */
export interface StorageSignal<T> extends WritableSignal<T | null | undefined> {
  /**
   * Writes a value to storage.
   *
   * @param value - The value to store; `undefined` removes the key
   * @returns A promise that resolves once the value is stored and the signal reads it. It rejects when
   * the write failed (e.g. the storage is full), or with a `TimeoutError` when it took over a second;
   * a write that timed out can still land later
   *
   * @example
   * ```typescript
   * readonly token = localStorageSignal<string>('auth', 'token');
   * // `succeeded` emits when the guard of the next page can read the token, `error` has a failed write
   * readonly signIn = actionSignal({ request: (token: string) => this.token.set(token) });
   * ```
   */
  set(value: T | null | undefined): Promise<void>;

  /**
   * Writes a value made from the one the signal reads now.
   *
   * @param updateFn - Makes the new value from the current one
   * @returns A promise that settles as the one of `set` does
   */
  update(updateFn: (value: T | null | undefined) => T | null | undefined): Promise<void>;

  /**
   * Deletes the value from storage and updates the signal to undefined.
   *
   * @returns A promise that settles as the one of `set` does
   *
   * @remarks
   * This method removes the key-value pair from the underlying storage
   * (localStorage, sessionStorage, or cookies) and updates the signal
   * to reflect the deletion by setting its value to `undefined`.
   *
   * All components or effects subscribed to this signal will be notified
   * of the change.
   *
   * @example
   * ```typescript
   * const userToken = localStorageSignal<string>('auth', 'token');
   * userToken.set('abc123');
   *
   * // Later, on logout
   * userToken.delete(); // Removes from storage, signal() returns undefined
   * ```
   */
  delete(): Promise<void>;
}

/**
 * The key of a storage signal: a fixed key, or a signal of the key to follow it as it changes
 * (`undefined` reads the empty key).
 *
 * @public
 */
export type StorageKeyType = string | Signal<string | undefined> | undefined;

/**
 * Creates a StorageSignal from a ReactiveStorage instance.
 *
 * @template T - The type of value stored
 * @param storage - The ReactiveStorage instance (localStorage, sessionStorage, or cookie storage)
 * @param store - The storage namespace/store name
 * @param key - The key within the store
 * @returns A StorageSignal that provides reactive access to the stored value
 *
 * @remarks
 * This is a low-level factory function that bridges Angular signals with ReactiveStorage.
 * Most applications should use the higher-level functions:
 * - {@link localStorageSignal} for localStorage
 * - {@link sessionStorageSignal} for sessionStorage
 * - {@link cookieStorageSignal} for cookies
 * - `chromeSyncStorageSignal`, `chromeLocalStorageSignal` and `chromeSessionStorageSignal` from
 *   `@telperion/ng-pack/storage-signals/chrome` for `chrome.storage`
 *
 * Use it directly for any other {@link ReactiveStorage}. Call it in an injection context: the
 * signal subscribes to the store when it is created. It reads `undefined` until the storage has
 * answered its first read (a storage loads asynchronously); on a storage that has answered already,
 * it reads the stored value right away.
 *
 * A key given as a signal is read in the same computation as the stored value: when the key changes,
 * the signal reads the new key's value at once, in every reader (the same task, a `computed`, an
 * effect in any order). It never pairs a key with the value of another key.
 *
 * The function:
 * 1. Converts the store's {@link ReactiveStorage.lookup} into an Angular signal with `toSignal`, and
 *    reads the key from it in a `computed`
 * 2. Creates a Proxy that intercepts calls to add `set`, `update`, and `delete` methods
 * 3. Ensures all storage operations propagate to both the underlying storage and the signal
 *
 * **Proxy Pattern:**
 * The returned signal is a Proxy that:
 * - Delegates reading to the underlying signal
 * - Provides `set()` to write values
 * - Provides `update()` for functional updates
 * - Provides `delete()` to remove the value
 *
 * @example
 * ```typescript
 * // Typically used internally by specialized signal creators
 * import { ReactiveWebLocalStorage } from '@telperion/reactive-storage';
 *
 * const storage = new ReactiveWebLocalStorage('my-app');
 * const userSignal = storageSignal<User>(storage, 'users', 'current');
 *
 * await userSignal.set({ id: 1, name: 'Alice' });
 * console.log(userSignal()); // { id: 1, name: 'Alice' }
 *
 * await userSignal.update(user => ({ ...user, name: 'Bob' }));
 * await userSignal.delete();
 * ```
 *
 * @public
 */
export function storageSignal<T>(
  storage: ReactiveStorage,
  store: string,
  key: StorageKeyType
): StorageSignal<T> {
  const resolvedKey = typeof key === 'string' || key === undefined ? () => key : key;
  const currentKey = computed(() => resolvedKey() ?? '');
  // The store is subscribed to once, whatever the key; the key is read from it in the same computation
  // as the key itself, so no read can see a key together with the value of another
  const read = toSignal(storage.lookup(store), { initialValue: NOTHING_STORED });
  const source = computed(() => read()<T | null | undefined>(currentKey()));

  function setter(value: T | null | undefined): Promise<void> {
    return storage.set(store, currentKey(), value);
  }

  function updater(updaterFn: (value: T | null | undefined) => T | null | undefined): Promise<void> {
    const currentValue = source();
    const newValue = updaterFn(currentValue);

    return storage.set(store, currentKey(), newValue);
  }

  function deleter(): Promise<void> {
    return storage.delete(store, currentKey());
  }

  return new Proxy(source as StorageSignal<T>, {
    apply() {
      return source();
    },
    get(target, prop, receiver) {
      switch (prop) {
        case 'set':
          return setter;
        case 'update':
          return updater;
        case 'delete':
          return deleter;
        case 'asReadonly':
          return () => source;
        default:
          return Reflect.get(target, prop, receiver);
      }
    }
  });
}
