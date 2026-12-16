import { AbstractReactiveWebStorage } from "./reactive-web-storage";

/**
 * Reactive storage on `localStorage`: data stays until it is removed, across tabs and browser restarts.
 *
 * Each store is one localStorage key, `<appName>/<storeName>`, holding the store as JSON.
 * Existing keys of the same app are read when the first value is requested.
 *
 * Every instance of the same app stays in step: in the same page, and in other tabs, windows and
 * same-origin frames, through the browser's `storage` event. Writes made without this library
 * (`localStorage.setItem`, devtools) are observed too.
 *
 * Where there is no `localStorage` (server-side rendering, Node) or it is blocked, the stores live in
 * memory for the life of the instance.
 *
 * Example usage:
 * ```ts
 * import { ReactiveWebLocalStorage } from '@telperion/reactive-storage/reactive-web-local-storage';
 *
 * const storage = new ReactiveWebLocalStorage<'settings'>('my-app');
 *
 * storage.get<'light' | 'dark'>('settings', 'theme').subscribe((theme) => {
 *   document.documentElement.dataset.theme = theme ?? 'light';
 * });
 *
 * await storage.set('settings', 'theme', 'dark'); // saved as my-app/settings = {"theme":"dark"}
 * ```
 *
 * @template S - Store name type: a union of string literals restricts the store names you can use
 */
export class ReactiveWebLocalStorage<S extends string = string> extends AbstractReactiveWebStorage<S> {
  /** `localStorage`, or a {@link MemoryStorage} where there is none (server-side rendering) or it is blocked */
  override readonly storage = AbstractReactiveWebStorage.globalStorage('localStorage');

  /**
   * @param appName - Namespace of this app's keys: each store is saved under `<appName>/<storeName>`. Defaults to `'app'`
   */
  constructor(
    override readonly appName = 'app'
  ) {
    super();
  }
}
