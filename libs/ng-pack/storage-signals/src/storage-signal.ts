import { ReactiveStorage } from '@telperion/reactive-storage';
import { observableSignalToSignal } from "@telperion/ng-pack/utils";
import { computed, Signal, WritableSignal } from "@angular/core";
import { map } from "rxjs";

/** A value of the storage with the key it was read for; `undefined` before anything was read */
interface KeyedValue<T> {
  key: string | undefined;
  value: T | null | undefined;
}

/** The delivered value when it was read for `key`; `undefined` while the value of `key` has not arrived yet */
function valueForKey<T>({ key: deliveredKey, value }: KeyedValue<T>, key: string): T | null | undefined {
  return deliveredKey === key ? value : undefined;
}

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
   * Deletes the value from storage and updates the signal to undefined.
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
  delete(): void;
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
 * signal reads the storage through an effect, so the stored value arrives only after that effect
 * has run (and, for an async storage, after the storage has answered). Until then it reads `undefined`.
 *
 * When the key is a signal and changes, the signal reads `undefined` until the value of the new key has
 * arrived, never the value of the previous key: a reader in the same task, a `computed` or an effect
 * that runs before the signal's own effect cannot pair the new key with the old key's value.
 *
 * The function:
 * 1. Converts the ReactiveStorage Observable into an Angular signal using `observableToSignal`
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
 * userSignal.set({ id: 1, name: 'Alice' });
 * console.log(userSignal()); // { id: 1, name: 'Alice' }
 *
 * userSignal.update(user => ({ ...user, name: 'Bob' }));
 * userSignal.delete();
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
  // Each value carries the key it was read for: between a key change and the effect that reads the
  // new key, the delivered value is still the old key's, and reading it must not pair it with the new key
  const source$ = computed(() => {
    const deliveredKey = currentKey();

    return storage.get<T>(store, deliveredKey).pipe(map((value) => ({ key: deliveredKey, value })));
  });
  const delivered = observableSignalToSignal<KeyedValue<T>>(source$, { key: undefined, value: undefined });
  const source = computed(() => valueForKey(delivered(), currentKey()));

  function setter(value: T | null | undefined) {
    storage.set(store, currentKey(), value);
  }

  function updater(updaterFn: (value: T | null | undefined) => T | null | undefined) {
    const currentValue = source();
    const newValue = updaterFn(currentValue);

    storage.set(store, currentKey(), newValue);
  }

  function deleter() {
    storage.delete(store, currentKey());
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
