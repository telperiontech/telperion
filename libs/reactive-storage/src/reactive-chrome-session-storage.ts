import { ReactiveChromeStorage } from './reactive-chrome-storage';

/**
 * Reactive storage on `chrome.storage.session`: kept in memory while the browser runs, shared by the extension's contexts and cleared when the browser closes or the extension reloads (Chrome 102+). Content scripts see it only after `setAccessLevel`.
 *
 * Works exactly like {@link ReactiveChromeStorage}, with the area bound. `chrome.storage.session` is read
 * when the instance is created, not when the module is imported.
 *
 * Example usage:
 * ```ts
 * import { ReactiveChromeSessionStorage } from '@telperion/reactive-storage/reactive-chrome-session-storage';
 *
 * const storage = new ReactiveChromeSessionStorage<'settings'>();
 *
 * await storage.set('state', 'step', 2); // survives the service worker stopping, not a browser restart
 * ```
 *
 * @template S - Store name type: a union of string literals restricts the store names you can use
 */
export class ReactiveChromeSessionStorage<S extends string = string> extends ReactiveChromeStorage<S> {
  constructor() {
    super(chrome.storage.session);
  }
}
