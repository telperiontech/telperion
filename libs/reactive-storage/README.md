# @telperion/reactive-storage

[![npm version](https://badge.fury.io/js/%40telperion%2Freactive-storage.svg)](https://badge.fury.io/js/%40telperion%2Freactive-storage)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Reactive RxJS-based wrapper for browser storage APIs (localStorage, sessionStorage, cookies, IndexedDB and, in browser extensions, `chrome.storage`). Provides an Observable-based API for real-time storage updates with support for nested property access. Instances on the same data stay in step: in the same page, and across tabs, windows and frames.

**Documentation:** [open-source.telperion.tr/reactive-storage](https://open-source.telperion.tr/reactive-storage)

## Features

- 🔄 **Reactive API**: Built on RxJS Observables for automatic change detection
- 📦 **Type-Safe**: Full TypeScript support with generics
- 🎯 **Nested Access**: Support for dot notation to access deep object properties
- 🔒 **Immutable**: Deep-frozen data guarantees immutability
- 🔁 **In step everywhere**: Instances in the same page, other tabs and frames observe each other's writes
- ⚡ **Ordered writes**: A FIFO queue per page and a Web Lock per store across tabs, so no write is lost
- 🌲 **Tree-Shakeable**: Import only what you need
- 🎨 **Framework Agnostic**: Works with any framework or vanilla JS

## Installation

```bash
npm install @telperion/reactive-storage
```

```bash
yarn add @telperion/reactive-storage
```

```bash
pnpm add @telperion/reactive-storage
```

## Quick Start

```typescript
import { ReactiveWebLocalStorage } from '@telperion/reactive-storage';

// Create storage instance
const storage = new ReactiveWebLocalStorage('my-app');

// Subscribe to changes
storage.get('user', 'profile.name').subscribe(name => {
  console.log('User name:', name);
});

// Update storage
await storage.set('user', 'profile.name', 'John Doe');
// Console logs: "User name: John Doe"
```

## API

### Classes

#### `ReactiveWebLocalStorage<S extends string>`

Reactive wrapper for `localStorage`. Data persists across browser sessions.

```typescript
const storage = new ReactiveWebLocalStorage(appName?: string);
```

**Parameters:**
- `appName` (optional): Application namespace (default: `'app'`). Used to prefix storage keys.

#### `ReactiveWebSessionStorage<S extends string>`

Reactive wrapper for `sessionStorage`. Data is cleared when the browser tab is closed.

```typescript
const storage = new ReactiveWebSessionStorage(appName?: string);
```

**Parameters:**
- `appName` (optional): Application namespace (default: `'app'`)

#### `ReactiveWebStorage<S extends string>`

Generic reactive storage wrapper. Allows using any `Storage` implementation.

```typescript
const storage = new ReactiveWebStorage(
  storage: Storage,
  appName?: string
);
```

#### `MemoryStorage`

An in-memory `Storage` (the Web Storage interface), without persistence. Use it with `ReactiveWebStorage` in tests, or wherever there is no browser storage.

```typescript
import { MemoryStorage } from '@telperion/reactive-storage/memory-storage';

const storage = new ReactiveWebStorage(new MemoryStorage(), 'my-app');
```

#### `MemoryCookieJar`

An in-memory stand-in for `document.cookie`: writing `name=value; …` sets a cookie, and `max-age=0` or a past `expires` removes it.

#### `ReactiveCookieStorage<S extends string>`

Reactive wrapper for browser cookies. Provides cookie-specific features including expiration control, and observes every change of its cookies, whoever makes it.

```typescript
const storage = new ReactiveCookieStorage(
  appName?: string,
  options?: ReactiveCookieStorageOptions
);
```

**Parameters:**
- `appName` (optional): Application namespace (default: `'app'`). Used to prefix cookie names.
- `options` (optional): Cookie configuration options

**Options:**
- `path` (string): URL path where cookie is valid. Default: not set (the browser uses the current page's path)
- `domain` (string): Domain where cookie is valid. Default: current domain
- `maxAge` (number): Cookie lifetime in seconds. Default: `undefined` (session cookie)
- `expires` (Date): Absolute expiration date. Default: `undefined`
- `secure` (boolean): HTTPS only flag. Default: `false`
- `sameSite` ('strict' | 'lax' | 'none'): CSRF protection level. Default: not set (the browser default, `lax` in current browsers)

**Important Limitations:**
- **Size Limit**: Cookies are limited to ~4KB each. The library enforces a 4000 byte limit and throws an error if exceeded.
- **Change Detection**: Every change of the app's cookies is observed: by another instance, another tab or frame, plain `document.cookie`, or the server's `Set-Cookie`. Browsers with the Cookie Store API (`cookieStore`, secure contexts only) report them with its `change` event; elsewhere `document.cookie` is read again every second. A cookie that expires is not reported by the Cookie Store API, and is noticed with the next change.
- **Cleanup**: Call `destroy()` when an instance is no longer used; it stops the listener or the timer.
- **httpOnly Cookies**: Cannot access cookies set by the server with the httpOnly flag.

**Example:**
```typescript
import { ReactiveCookieStorage } from '@telperion/reactive-storage';

// Single instance
const storage = new ReactiveCookieStorage('my-app', {
  path: '/',
  maxAge: 86400, // 1 day
  secure: true,
  sameSite: 'strict'
});

// Subscribe to changes
storage.get('preferences', 'theme').subscribe(theme => {
  console.log('Theme:', theme);
});

// Set with default options
await storage.set('preferences', '', { theme: 'dark' });

// Another instance on the same cookies, here or in another tab, is notified too
const elsewhere = new ReactiveCookieStorage('my-app', { path: '/' });

elsewhere.get('preferences', 'theme').subscribe(theme => {
  console.log('Theme elsewhere:', theme);
});
```

#### `ReactiveChromeStorage<S extends string>`

Reactive wrapper for a `chrome.storage` area in a browser extension: `chrome.storage.sync`, `local`, `session`, `managed` (read-only), or any other `chrome.storage.StorageArea`.

```typescript
import { ReactiveChromeStorage } from '@telperion/reactive-storage/reactive-chrome-storage';

const storage = new ReactiveChromeStorage<'settings' | 'widgets'>(chrome.storage.sync);

storage.get<'light' | 'dark'>('settings', 'theme').subscribe(theme => console.log(theme));

await storage.set('settings', 'theme', 'dark'); // item "settings" = { theme: 'dark' }
```

The area is bound already in `ReactiveChromeSyncStorage`, `ReactiveChromeLocalStorage` and `ReactiveChromeSessionStorage`, each from its own subpath:

```typescript
import { ReactiveChromeSyncStorage } from '@telperion/reactive-storage/reactive-chrome-sync-storage';

const storage = new ReactiveChromeSyncStorage<'settings'>();
```

**Parameters:**
- `area`: the `chrome.storage.StorageArea` the stores are saved in.

**How it differs from the Web Storage wrappers:**
- **One item per store, no prefix**: each store is an item named after the store, holding the value itself (the area serializes it). The area belongs to the extension, so there is no `appName`.
- **Changes from everywhere**: changes are observed through the area's `onChanged` event (Chrome 73+), so writes from the service worker, a popup, other tabs, other instances and, for `sync`, other devices reach every subscriber.
- **No `chrome` at import time**: `chrome` is read only through the area you pass (or, for the bound variants, when the instance is created), so the module can be imported in tests and server-side code. Test with a fake `StorageArea`.
- **Quotas apply**: `chrome.storage.sync` allows about 100 KB in all, 8 KB per item and 120 writes a minute; `local` allows 10 MB (more with the `unlimitedStorage` permission).
- **Types**: the API types come from `@types/chrome`. Install it as a dev dependency and add it to the `types` of your tsconfig. These classes are exported from their subpaths only, not from the package root, so apps without `@types/chrome` are not affected.

#### `ReactiveIndexedDb<S extends string>`

Reactive storage on an IndexedDB object store, built on `IndexedDb` from `@telperion/dom-utils/indexed-db`. Each store is one record of the object store, keyed by the store name.

Let it open a database of its own:

```typescript
import { ReactiveIndexedDb } from '@telperion/reactive-storage/reactive-indexed-db';

// Database "my-app/reactive-storage", object store "stores"
const storage = new ReactiveIndexedDb<'settings'>('my-app');
```

Or use an object store of the database your app already declares, next to its other stores. Your migration creates it with out-of-line keys:

```typescript
import { IndexedDb } from '@telperion/dom-utils/indexed-db';
import { ReactiveIndexedDb } from '@telperion/reactive-storage/reactive-indexed-db';

const db = new IndexedDb<AppDb>('my-app', {
  migrations: [
    m => m.createStore('chunks', { keyPath: ['contentId', 'index'] }),
    m => m.createStore('settings'), // for ReactiveIndexedDb
  ],
});

const storage = new ReactiveIndexedDb<'player' | 'peers'>(db, 'settings');
```

- `db`: the `IndexedDb` the stores are saved in; `objectStore`: its object store.
- **JSON-like values only**: every write goes through JSON, as in the other storages. Keep files, `Blob`s and other large or binary data in `IndexedDb` directly, ideally in the same database: the browser keeps `Blob`s on disk and reads them only when asked.
- **In step everywhere**: changes come from `IndexedDb.changes()`, so writes of other instances, tabs, frames and workers of the origin reach the subscribers, whether they wrote through `ReactiveIndexedDb` or `IndexedDb` (writes of migrations are not reported). A range delete or `clear()` of the object store re-reads every store seen so far.
- **No IndexedDB** (server-side rendering, Node, a browser that blocks it): the stores are empty and writes reject with `IndexedDbUnavailableError`.
- **Outdated or closed database**: when another tab opens the database with a newer version (`db.outdated`), or it is closed, subscribers keep the last values, no more changes arrive and writes reject with `IndexedDbOutdatedError` / `IndexedDbClosedError`.
- **First write and upgrades**: the database opens on first use, inside the write's one-second limit. An upgrade that waits for another tab to close an older connection can make that write time out; use the database's `onBlocked` option to ask the user to close it.
- **`destroy()`** stops listening, and closes the database only when the instance opened it (the short form).
- Exported from its subpath only, not from the package root, so apps that do not use it do not load `@telperion/dom-utils`.

### Methods

All methods are available on storage instances:

#### `get<T>(storeName: string, key?: string | Promise<string> | Observable<string>): Observable<T>`

Get an Observable that emits the current value and all future updates.

**Parameters:**
- `storeName`: Name of the storage store
- `key` (optional): Property path using dot notation (e.g., `'user.settings.theme'`). Empty string or omit for entire store. Given as an Observable, the value follows the latest key: once a new key has arrived, no value of an earlier key is emitted.

**Returns:** `Observable<T>` that emits on value changes

**Example:**
```typescript
// Get entire store
storage.get('user').subscribe(user => console.log(user));

// Get nested property
storage.get('user', 'profile.email').subscribe(email => console.log(email));

// Typed return
storage.get<string>('user', 'profile.name').subscribe(name => {
  // name is typed as string
});

// A key that changes: the device id of whoever is signed in
storage.get<string>('device', userId$.pipe(map(id => `${id}.id`))).subscribe(deviceId => console.log(deviceId));
```

#### `lookup(storeName: string): Observable<ReactiveStorageLookup>`

Get an Observable of the store as a function that reads it by key path (`read<T>(key?: string): T`). It emits the store as it is now and again whenever that store changes (changes of other stores do not emit). Reading a key from the latest function gives what `get` gives for that key at that moment.

Use it when the key comes from another reactive system and each key must be read at once: subscribe once, keep the latest function, call it with the current key. Angular's storage signals in `@telperion/ng-pack/storage-signals` are built this way:

```typescript
const read = toSignal(storage.lookup('device'), { initialValue: () => undefined });
const deviceId = computed(() => read()<string>(`${userId()}.id`)); // always the signed-in user's id
```

#### `set(storeName: string, key: string, value: any): Promise<void>`

Set a value in storage. Overwrites existing value. Pass `undefined` to remove.

The value is stored as JSON. A write that would leave the store as it is (compared as JSON), such as deleting a store or property that does not exist, resolves at once and emits nothing.

**Example:**
```typescript
// Set entire store
await storage.set('user', '', { name: 'John', age: 30 });

// Set nested property
await storage.set('user', 'profile.name', 'John Doe');

// Remove a value
await storage.set('user', 'profile.name', undefined);
```

#### `patch(storeName: string, key: string, value: any): Promise<void>`

Merge the properties of an object into the object at a path, one level deep. `null` and `undefined` properties are skipped; when there is no object yet, the value starts a new one.

**Example:**
```typescript
await storage.set('user', '', { name: 'John', age: 30 });

// Merge partial data
await storage.patch('user', '', { age: 31, email: 'john@example.com' });
// Result: { name: 'John', age: 31, email: 'john@example.com' }
```

#### `delete(storeName: string, key?: string): Promise<void>`

Delete a value from storage.

**Example:**
```typescript
// Delete a nested property
await storage.delete('user', 'profile.email');

// Delete entire store
await storage.delete('user');
```

#### `push(storeName: string, key: string, ...values: any[]): Promise<void>`

Add items to an array in storage.

**Example:**
```typescript
await storage.set('todos', 'items', ['Task 1']);

await storage.push('todos', 'items', 'Task 2', 'Task 3');
// Result: ['Task 1', 'Task 2', 'Task 3']
```

#### `drop(storeName: string, key: string, value: any): Promise<void>`

Remove the first item of an array in storage that equals the value. Items are compared by content (as JSON), so objects match when they have the same properties and values.

**Example:**
```typescript
await storage.set('todos', 'items', ['Task 1', 'Task 2', 'Task 3']);

await storage.drop('todos', 'items', 'Task 2');
// Result: ['Task 1', 'Task 3']
```

## Usage Examples

### Basic Usage

```typescript
import { ReactiveWebLocalStorage } from '@telperion/reactive-storage';

const storage = new ReactiveWebLocalStorage('my-app');

// Subscribe to changes
const subscription = storage.get('settings', 'theme').subscribe(theme => {
  document.body.setAttribute('data-theme', theme || 'light');
});

// Update value
await storage.set('settings', 'theme', 'dark');

// Clean up
subscription.unsubscribe();
```

### Working with Nested Objects

```typescript
// Initialize user data
await storage.set('user', '', {
  profile: {
    name: 'John Doe',
    email: 'john@example.com'
  },
  preferences: {
    notifications: true,
    language: 'en'
  }
});

// Subscribe to nested property
storage.get('user', 'preferences.notifications').subscribe(enabled => {
  console.log('Notifications:', enabled);
});

// Update nested property
await storage.set('user', 'preferences.language', 'es');
```

### Working with Arrays

```typescript
// Initialize array
await storage.set('todos', 'items', []);

// Add items
await storage.push('todos', 'items', 
  { id: 1, text: 'Buy milk', done: false },
  { id: 2, text: 'Walk dog', done: false }
);

// Subscribe to changes
storage.get('todos', 'items').subscribe(todos => {
  console.log('Total todos:', todos.length);
});

// Remove item
const itemToRemove = { id: 1, text: 'Buy milk', done: false };
await storage.drop('todos', 'items', itemToRemove);
```

### Type Safety

```typescript
interface User {
  name: string;
  email: string;
  age: number;
}

type StoreName = 'user' | 'settings' | 'todos';

const storage = new ReactiveWebLocalStorage<StoreName>('my-app');

// TypeScript will enforce valid store names
storage.get<User>('user').subscribe(user => {
  // user is typed as User
  console.log(user.name.toUpperCase());
});

// This would cause a TypeScript error:
// storage.get('invalid-store'); ❌
```

### Working with Cookies

Cookies provide unique features like expiration control and HTTP transmission. Cookie options are configured at instance creation time.

```typescript
import { ReactiveCookieStorage } from '@telperion/reactive-storage';

// Session cookie (no expiration)
const sessionStorage = new ReactiveCookieStorage('my-app', {
  path: '/',
  secure: true,
  sameSite: 'strict'
});

await sessionStorage.set('session', '', { 
  userId: '123', 
  token: 'abc' 
});

// Persistent cookie with 1 week expiration
const persistentStorage = new ReactiveCookieStorage('my-app', {
  path: '/',
  maxAge: 604800, // 7 days in seconds
  secure: true,
  sameSite: 'strict'
});

await persistentStorage.set('remember', '', { username: 'john' });

// Cookie with absolute expiration date
const tempStorage = new ReactiveCookieStorage('my-app', {
  path: '/',
  expires: new Date('2026-12-31'),
  secure: true,
  sameSite: 'strict'
});

await tempStorage.set('temp', '', { data: 'value' });

// Instances on the same cookies stay in step, whatever their options
const storageOne = new ReactiveCookieStorage('my-app', { path: '/', secure: true, sameSite: 'strict' });
const storageTwo = new ReactiveCookieStorage('my-app', { path: '/', sameSite: 'lax' });

storageTwo.get('preferences', 'theme').subscribe(theme => {
  // Receives the writes of storageOne, of other tabs and of the server too
  console.log('Theme changed:', theme);
});

await storageOne.set('preferences', '', { theme: 'dark' });

// Size limit handling
try {
  const largeData = { items: new Array(1000).fill('data') };
  await storage.set('large', '', largeData);
} catch (error) {
  console.error('Cookie too large:', error.message);
  // Use localStorage for large data instead
}

// Cleanup when done
storageOne.destroy(); // Stops its change listener or timer
storageTwo.destroy();
```

**Cookie Best Practices:**
- Use cookies for small, security-sensitive data (auth tokens, preferences)
- Use `secure: true` in production for HTTPS
- Use `sameSite: 'strict'` for CSRF protection
- Call `destroy()` when disposing instances: it stops the change listener or timer
- Use localStorage for data > 4KB

### Integration with Framework-Specific Wrappers

This library serves as the foundation for framework-specific integrations:

- **Angular**: See [@telperion/ng-pack](https://www.npmjs.com/package/@telperion/ng-pack) for Signal-based storage
- **React**: See [@telperion/react-utils](https://www.npmjs.com/package/@telperion/react-utils) for hooks-based storage

## How It Works

### Web Storage (localStorage/sessionStorage)

1. **Storage Namespacing**: Data is stored with app-prefixed keys (e.g., `my-app/user`)
2. **JSON Serialization**: All data is serialized to JSON for storage compatibility
3. **Change Tracking**: Instances on the same `Storage` object in a page tell each other which key they wrote; the browser's `storage` event reports what other tabs, windows and frames wrote (through this library or not, `clear()` included). The value is then read from the storage
4. **FIFO Queue**: Write operations of a page are queued using `@FifoPromise` decorator to prevent race conditions
5. **Immutability**: All emitted values are deep-frozen to prevent accidental mutations
6. **Scope**: `localStorage` is shared by every tab and frame of the origin, so all of them stay in step. `sessionStorage` belongs to one tab: it is shared, and kept in step, only with same-origin frames inside that tab

### Cookie Storage

1. **Cookie Namespacing**: Cookie names are prefixed with app name (e.g., `my-app_user`)
2. **JSON Serialization + Encoding**: Data is JSON-stringified then URL-encoded for cookie compatibility
3. **Change Tracking**: A write here, the Cookie Store API's `change` event, or a one-second timer where the browser lacks that API, leads to reading `document.cookie` again; cookies that differ from the last reading are emitted
4. **FIFO Queue**: Write operations of a page are queued using `@FifoPromise` decorator to prevent race conditions
5. **Immutability**: All emitted values are deep-frozen to prevent accidental mutations
6. **Size Validation**: Enforces 4KB limit before setting cookies

### IndexedDB

1. **One record per store**: in the object store you name, or `stores` of the database `<appName>/reactive-storage`; the key is the store name
2. **JSON Serialization**: values go through JSON before they are saved, as in the other storages
3. **Change Tracking**: `IndexedDb.changes()` reports the keys others wrote, over a `BroadcastChannel` named after the database; each is read again, in order. A range delete or `clear()` names no keys, so every store seen so far is read again
4. **FIFO Queue**, **Web Lock** per store (`indexeddb/<database>/<objectStore>`) and **Immutability** as everywhere

### Writes from several tabs

A write (`set`, `patch`, `delete`, `push`, `drop`) reads the store as it is saved at that moment, not as the instance last observed it, and holds a [Web Lock](https://developer.mozilla.org/docs/Web/API/Web_Locks_API) on the store while it reads and saves. Two tabs that `push` to the same array at the same time therefore both keep their item.

- The lock is per store: writes to different stores do not wait for each other.
- Web Locks exist in secure contexts (HTTPS, `localhost`). Elsewhere, and in Node, only the writes of one page are kept in order.
- Locks belong to an origin. Cookies shared between subdomains with `domain` are observed across them, but their writes are not kept apart.

### Releasing an instance

`destroy()` stops an instance from observing its storage (the `storage` listener, the cookie listener or timer, `chrome.storage.onChanged`, the IndexedDB changes). Call it for instances that do not live as long as the page.

## Server-Side Rendering

The storages can be created where there is no browser (Node, server-side rendering, prerendering):

- `ReactiveWebLocalStorage` and `ReactiveWebSessionStorage` use a new `MemoryStorage` when there is no `localStorage` / `sessionStorage`, or when reading it throws (blocked storage, sandboxed iframes).
- `ReactiveCookieStorage` uses a new `MemoryCookieJar` when there is no `document`.
- `ReactiveIndexedDb` is empty where there is no IndexedDB, and its writes reject.

Nothing is read from the browser when a module is loaded. On the server each instance has its own memory, so create one per request or render (framework integrations such as `@telperion/ng-pack/storage-signals` do this). Values written there are not sent to the browser.

## Browser Compatibility

Works in all modern browsers that support:
- Web Storage API (localStorage/sessionStorage) - for web storage classes
- Cookie API (document.cookie) - for cookie storage class
- IndexedDB and `BroadcastChannel` - for `ReactiveIndexedDb`
- ES2015+ features
- RxJS 7+

## Building

```bash
pnpm nx run reactive-storage:build
```

## Testing

```bash
pnpm nx run reactive-storage:test
```

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

MIT © Telperion Technology
