import { createContext, PropsWithChildren } from "react";
import { ReactiveWebSessionStorage } from "@telperion/reactive-storage/reactive-web-session-storage";
import type { ReactiveWebStorage } from "@telperion/reactive-storage/reactive-web-storage";
import { useConstant } from "@telperion/react-utils/hooks/constant.hook";
import { useStorage } from "@telperion/react-utils/storage/storage.hook";

import { StorageContextProps } from "./storage.type";

/** The sessionStorage-backed reactive storage that {@link useSessionStorage} reads; provided by {@link SessionStorageContextProvider} */
export const SessionStorageContext = createContext<ReactiveWebStorage>(null!);

/**
 * Provides one `ReactiveWebSessionStorage` (from `@telperion/reactive-storage`) to the components below it.
 * Its data lasts as long as the tab.
 *
 * Components that use the same storage see each other's changes, and so do other storage instances
 * of the same app in the same tab (the page and its same-origin frames).
 *
 * @example
 * ```tsx
 * <SessionStorageContextProvider appName="my-app">
 *   <App />
 * </SessionStorageContextProvider>
 * ```
 */
export function SessionStorageContextProvider({ appName, children }: PropsWithChildren<StorageContextProps>) {
  const store = useConstant(() => new ReactiveWebSessionStorage(appName));

  return <SessionStorageContext.Provider value={store}>
    {children}
  </SessionStorageContext.Provider>;
}

/**
 * A key of a sessionStorage store as React state, from the storage of the nearest {@link SessionStorageContextProvider}.
 *
 * @example
 * ```tsx
 * const [theme, setTheme] = useSessionStorage<'light' | 'dark'>('settings', 'theme', 'light');
 * const [todos, , { push, drop }] = useSessionStorage<string[]>('todos', 'items', []);
 * ```
 *
 * @param storeName - The store: saved as one sessionStorage key, `<appName>/<storeName>`
 * @param key - The key in the store
 * @param defaultValue - The value until the store has one
 * @returns `[value, set, { patch, delete, drop, push }]`
 */
export function useSessionStorage<T>(storeName: string, key: string, defaultValue?: T) {
  return useStorage(SessionStorageContext, storeName, key, defaultValue);
}
