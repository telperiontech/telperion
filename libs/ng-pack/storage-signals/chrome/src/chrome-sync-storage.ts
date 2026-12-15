import type { Provider } from '@angular/core';
import { ReactiveChromeSyncStorage } from '@telperion/reactive-storage/reactive-chrome-sync-storage';
import type { StorageKeyType, StorageSignal } from '@telperion/ng-pack/storage-signals';

import { ChromeStorageBackend } from './chrome-storage-backend';

const backend = new ChromeStorageBackend('Sync', () => new ReactiveChromeSyncStorage());

/**
 * Provides the storage behind chromeSyncStorageSignal, on `chrome.storage.sync`: synced to every browser the user is signed in to, with small quotas (100 KB in all, 8 KB per item, 120 writes a minute).
 *
 * @returns An Angular provider configuration
 *
 * @remarks
 * Creates one `ReactiveChromeSyncStorage` (`@telperion/reactive-storage`) per app, when the app first
 * injects it: `chrome.storage.sync` is read then, not when the config is evaluated.
 *
 * The area belongs to the extension alone, so there is no app name: each store is one item of the
 * area, named after the store, holding the store's value as it is (no JSON strings).
 *
 * @example
 * ```typescript
 * // app.config.ts of an extension page
 * import { ApplicationConfig } from '@angular/core';
 * import { provideChromeSyncStorage } from '@telperion/ng-pack/storage-signals/chrome';
 *
 * export const appConfig: ApplicationConfig = {
 *   providers: [provideChromeSyncStorage()],
 * };
 * ```
 *
 * @public
 */
export function provideChromeSyncStorage(): Provider {
  return backend.provide();
}

/**
 * Creates a signal of a value in `chrome.storage.sync`: synced to every browser the user is signed in to, with small quotas (100 KB in all, 8 KB per item, 120 writes a minute).
 *
 * @template T - The type of value stored
 * @param store - The store: the item of the area the value lives in
 * @param key - The key within the store (dot notation reaches nested properties), or a signal of it
 * @returns A StorageSignal that follows the stored value
 *
 * @remarks
 * Must be called in an injection context, after {@link provideChromeSyncStorage}.
 *
 * **Changes from elsewhere:** the signal follows writes made in the service worker, other extension pages and the extension on the user's other devices, through the area's `onChanged` event.
 *
 * **Timing:** `chrome.storage` answers asynchronously. The signal reads `undefined` until its effect
 * has run and the area has answered; a template simply renders again then. Code that must wait for
 * the stored value (a guard, a resolver) cannot rely on `await defer()` as with web storage: read
 * the area once instead, e.g. `firstValueFrom(new ReactiveChromeSyncStorage().get(store, key))`.
 *
 * @example
 * ```typescript
 * import { Component } from '@angular/core';
 * import { chromeSyncStorageSignal } from '@telperion/ng-pack/storage-signals/chrome';
 *
 * @Component({
 *   selector: 'app-theme',
 *   template: `<button (click)="theme.set(theme() === 'dark' ? 'light' : 'dark')">{{ theme() ?? 'light' }}</button>`,
 * })
 * export class ThemeComponent {
 *   readonly theme = chromeSyncStorageSignal<'light' | 'dark'>('settings', 'theme');
 * }
 * ```
 *
 * @throws Error if {@link provideChromeSyncStorage} was not called in application config
 *
 * @public
 */
export function chromeSyncStorageSignal<T>(store: string, key: StorageKeyType): StorageSignal<T> {
  return backend.signal<T>(store, key);
}
