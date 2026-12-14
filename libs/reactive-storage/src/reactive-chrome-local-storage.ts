import { ReactiveChromeStorage } from './reactive-chrome-storage';

/**
 * Reactive storage on `chrome.storage.local`: kept on this device until the extension removes it or is uninstalled (10 MB, more with the `unlimitedStorage` permission).
 *
 * Works exactly like {@link ReactiveChromeStorage}, with the area bound. `chrome.storage.local` is read
 * when the instance is created, not when the module is imported.
 *
 * Example usage:
 * ```ts
 * import { ReactiveChromeLocalStorage } from '@telperion/reactive-storage/reactive-chrome-local-storage';
 *
 * const storage = new ReactiveChromeLocalStorage<'settings'>();
 *
 * await storage.set('cache', 'feeds', feeds); // stays on this device
 * ```
 *
 * @template S - Store name type: a union of string literals restricts the store names you can use
 */
export class ReactiveChromeLocalStorage<S extends string = string> extends ReactiveChromeStorage<S> {
  constructor() {
    super(chrome.storage.local);
  }
}
