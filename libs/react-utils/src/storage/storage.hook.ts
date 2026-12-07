import type { ReactiveWebStorage } from "@telperion/reactive-storage/reactive-web-storage";
import { Context, useCallback, useContext, useMemo, useState } from "react";
import { useSubscribe } from "@telperion/react-utils/hooks/subscribe.hook";

import type { StorageItem } from "./storage.type";

/**
 * A key of a reactive storage store as React state: the value, a setter, and the store's other operations.
 * The value follows every change made through the same storage instance, from any component.
 *
 * {@link useLocalStorage} and {@link useSessionStorage} call it with their context.
 *
 * @param context - The context that provides the storage
 * @param storeName - The store: saved as one key, `<appName>/<storeName>`
 * @param key - The key in the store
 * @param defaultValue - The value until the store has one
 * @returns `[value, set, { patch, delete, drop, push }]`
 */
export function useStorage<T>(context: Context<ReactiveWebStorage>, storeName: string, key: string, defaultValue?: T) {
  const store = useContext(context);
  const [value, stateSetter] = useState(defaultValue);
  const setter = useCallback((value: T) => {
    store.set(storeName, key, value);
  }, [store, storeName, key]);
  const operations = useMemo(() => ({
    patch: (value: Partial<T>) => store.patch(storeName, key, value),
    delete: () => store.delete(storeName, key),
    drop: (value: StorageItem<T>) => store.drop(storeName, key, value),
    push: (...values: StorageItem<T>[]) => store.push(storeName, key, ...values),
  }), [store, storeName, key]);

  useSubscribe(store.get(storeName, key), value => { stateSetter(value as T); }, [store, storeName, key]);

  return useMemo(() => [value, setter, operations] as const, [value, setter, operations]);
}
