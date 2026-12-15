import { createContext, PropsWithChildren } from "react";
import { ReactiveWebLocalStorage } from "@telperion/reactive-storage/reactive-web-local-storage";
import type { ReactiveWebStorage } from "@telperion/reactive-storage/reactive-web-storage";
import { useConstant } from "@telperion/react-utils/hooks/constant.hook";
import { useStorage } from "@telperion/react-utils/storage/storage.hook";

import { StorageContextProps } from "./storage.type";

/** The localStorage-backed reactive storage that {@link useLocalStorage} reads; provided by {@link LocalStorageContextProvider} */
export const LocalStorageContext = createContext<ReactiveWebStorage>(null!);

/**
 * Provides one `ReactiveWebLocalStorage` (from `@telperion/reactive-storage`) to the components below it.
 * Its data stays until it is removed, across reloads and browser restarts.
 *
 * Components that use the same storage see each other's changes, and so do other storage instances
 * of the same app: in the same page and in other tabs, windows and frames.
 *
 * @example
 * ```tsx
 * <LocalStorageContextProvider appName="my-app">
 *   <App />
 * </LocalStorageContextProvider>
 * ```
 */
export function LocalStorageContextProvider({ appName, children }: PropsWithChildren<StorageContextProps>) {
  const store = useConstant(() => new ReactiveWebLocalStorage(appName));

  return <LocalStorageContext.Provider value={store}>
    {children}
  </LocalStorageContext.Provider>;
}

/**
 * A key of a localStorage store as React state, from the storage of the nearest {@link LocalStorageContextProvider}.
 *
 * @example
 * ```tsx
 * const [theme, setTheme] = useLocalStorage<'light' | 'dark'>('settings', 'theme', 'light');
 * const [todos, , { push, drop }] = useLocalStorage<string[]>('todos', 'items', []);
 * ```
 *
 * @param storeName - The store: saved as one localStorage key, `<appName>/<storeName>`
 * @param key - The key in the store
 * @param defaultValue - The value until the store has one
 * @returns `[value, set, { patch, delete, drop, push }]`
 */
export function useLocalStorage<T>(storeName: string, key: string, defaultValue?: T) {
  return useStorage(LocalStorageContext, storeName, key, defaultValue);
}
