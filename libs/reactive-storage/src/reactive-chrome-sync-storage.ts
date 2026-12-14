import { ReactiveChromeStorage } from './reactive-chrome-storage';

/**
 * Reactive storage on `chrome.storage.sync`: synced to every browser the user is signed in to, with small quotas (100 KB in all, 8 KB per item, 120 writes a minute).
 *
 * Works exactly like {@link ReactiveChromeStorage}, with the area bound. `chrome.storage.sync` is read
 * when the instance is created, not when the module is imported.
 *
 * Example usage:
 * ```ts
 * import { ReactiveChromeSyncStorage } from '@telperion/reactive-storage/reactive-chrome-sync-storage';
 *
 * const storage = new ReactiveChromeSyncStorage<'settings'>();
 *
 * await storage.set('settings', 'theme', 'dark'); // reaches the extension on the user's other devices too
 * ```
 *
 * @template S - Store name type: a union of string literals restricts the store names you can use
 */
export class ReactiveChromeSyncStorage<S extends string = string> extends ReactiveChromeStorage<S> {
  constructor() {
    super(chrome.storage.sync);
  }
}
