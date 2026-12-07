/**
 * The props of {@link LocalStorageContextProvider} and {@link SessionStorageContextProvider}.
 */
export interface StorageContextProps {
  /** Namespace of the app's keys: each store is saved under `<appName>/<storeName>`. Defaults to `'app'` */
  appName?: string;
}

/** An item of a stored list: what `push` adds and `drop` removes */
export type StorageItem<T> = T extends readonly (infer I)[] ? I : never;
