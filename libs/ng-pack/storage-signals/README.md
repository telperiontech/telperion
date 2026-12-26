# @telperion/ng-pack/storage-signals

Angular signals-based wrapper for browser's localStorage, sessionStorage, cookies and (in extensions) chrome.storage with reactive updates.

## Features

- 🚀 **Signal-based API** - Seamlessly integrate with Angular's signal system
- 🔄 **Reactive updates** - Automatically sync changes across components
- 🎯 **Type-safe** - Full TypeScript support with generic typing
- 🏪 **Triple storage support** - Works with localStorage, sessionStorage, and cookies
- 🔑 **Namespaced storage** - Organize storage with app names and store names
- 🎯 **Nested property access** - Access deep object properties using dot notation
- 🧹 **Simple API** - Signal interface with `set()`, `update()`, and `delete()` methods
- 🍪 **Cookie configuration** - Full control over cookie options (secure, sameSite, maxAge, etc.)
- 🔗 **Cross-tab sync** - Local storage and cookie signals follow changes made in other tabs and frames; session storage signals those of frames in the same tab
- 🧩 **Chrome extensions** - `chrome.storage.sync`, `local` and `session` as signals, following changes from the service worker and other extension pages (`@telperion/ng-pack/storage-signals/chrome`)

## Installation

This is a secondary entry point of `@telperion/ng-pack`. Import from `@telperion/ng-pack/storage-signals`.

```bash
npm install @telperion/ng-pack
```

## Setup

### Local Storage

Configure localStorage in your application config:

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideLocalStorage } from '@telperion/ng-pack/storage-signals';

export const appConfig: ApplicationConfig = {
  providers: [
    provideLocalStorage('my-app'), // Optional app name for namespacing
    // ... other providers
  ]
};
```

### Session Storage

Configure sessionStorage in your application config:

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideSessionStorage } from '@telperion/ng-pack/storage-signals';

export const appConfig: ApplicationConfig = {
  providers: [
    provideSessionStorage('my-app'), // Optional app name for namespacing
    // ... other providers
  ]
};
```

### Cookie Storage

Configure cookie storage in your application config:

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideCookieStorage } from '@telperion/ng-pack/storage-signals';

export const appConfig: ApplicationConfig = {
  providers: [
    provideCookieStorage('my-app', {
      path: '/',
      secure: true,
      sameSite: 'strict',
      maxAge: 86400 // 24 hours
    }),
    // ... other providers
  ]
};
```

**Cookie Options:**
- `path` - Cookie path (default: current path)
- `domain` - Cookie domain (default: current domain)
- `secure` - Require HTTPS (recommended for production)
- `sameSite` - CSRF protection: `'strict'` | `'lax'` | `'none'`
- `maxAge` - Expiry time in seconds
- `expires` - Expiry as Date object

## Usage

### Basic Usage

```typescript
import { Component } from '@angular/core';
import { localStorageSignal } from '@telperion/ng-pack/storage-signals';

@Component({
  selector: 'app-user-settings',
  template: `
    <div>
      <p>Theme: {{ theme() }}</p>
      <button (click)="toggleTheme()">Toggle Theme</button>
      <button (click)="resetTheme()">Reset</button>
    </div>
  `
})
export class UserSettingsComponent {
  // Create a signal connected to localStorage
  theme = localStorageSignal<string>('settings', 'theme');

  toggleTheme() {
    this.theme.update(current => current === 'dark' ? 'light' : 'dark');
  }

  resetTheme() {
    this.theme.delete();
  }
}
```

### Session Storage

```typescript
import { Component } from '@angular/core';
import { sessionStorageSignal } from '@telperion/ng-pack/storage-signals';

@Component({
  selector: 'app-wizard',
  template: `
    <div>
      <p>Current Step: {{ currentStep() }}</p>
      <button (click)="nextStep()">Next</button>
    </div>
  `
})
export class WizardComponent {
  currentStep = sessionStorageSignal<number>('wizard', 'currentStep');

  nextStep() {
    this.currentStep.update(step => (step ?? 0) + 1);
  }
}
```

### Cookie Storage

```typescript
import { Component } from '@angular/core';
import { cookieStorageSignal } from '@telperion/ng-pack/storage-signals';

@Component({
  selector: 'app-auth',
  template: `
    <div>
      @if (authToken()) {
        <p>Authenticated</p>
        <button (click)="logout()">Logout</button>
      } @else {
        <button (click)="login()">Login</button>
      }
    </div>
  `
})
export class AuthComponent {
  // Create a signal connected to cookies with custom options
  authToken = cookieStorageSignal<string>('auth', 'token', {
    secure: true,
    sameSite: 'strict',
    maxAge: 3600 // 1 hour
  });

  login() {
    this.authToken.set('abc123token');
  }

  logout() {
    this.authToken.delete();
  }
}
```

**Important:** Cookies have a ~4KB size limit. The library enforces a 4000-byte limit and rejects a larger write's promise with an error. Use localStorage for larger data.

### Nested Property Access

One of the most powerful features is the ability to access nested object properties using dot notation:

```typescript
@Component({
  selector: 'app-preferences',
  template: `
    <div>
      <p>Theme: {{ theme() ?? 'light' }}</p>
      <p>Language: {{ language() ?? 'en' }}</p>
      <p>Notifications: {{ notifications() ?? true }}</p>
      <button (click)="updateLanguage('es')">Spanish</button>
      <button (click)="toggleNotifications()">Toggle Notifications</button>
    </div>
  `
})
export class PreferencesComponent {
  // Access nested properties directly with dot notation
  theme = localStorageSignal<string>('user', 'preferences.theme');
  language = localStorageSignal<string>('user', 'preferences.language');
  notifications = localStorageSignal<boolean>('user', 'preferences.notifications');

  updateLanguage(language: string) {
    this.language.set(language);
  }

  toggleNotifications() {
    this.notifications.update(enabled => !(enabled ?? true));
  }
}
```

This approach provides several benefits:
- Each property has its own reactive signal
- No need for optional chaining or null checks in templates
- Updates to one property don't trigger re-renders for components using other properties
- More granular control and better performance

### Cross-Component Synchronization

Changes to storage signals are automatically synchronized across all components, and across the tabs and frames that share the storage (local storage and cookies: every tab of the site; session storage: the frames of one tab):

```typescript
// Component A
@Component({
  selector: 'app-sidebar',
  template: `<p>Count: {{ count() }}</p>`
})
export class SidebarComponent {
  count = localStorageSignal<number>('app', 'count');
}

// Component B
@Component({
  selector: 'app-header',
  template: `
    <button (click)="increment()">
      Count: {{ count() }}
    </button>
  `
})
export class HeaderComponent {
  count = localStorageSignal<number>('app', 'count');

  increment() {
    this.count.update(n => (n ?? 0) + 1);
  }
}
// Both components will show the same value and update together!
```

### Waiting for a Write

Writes are asynchronous: right after `set()`, `update()` or `delete()` the signal still reads the old value. Each returns a promise that resolves once the value is stored and the signal reads it, and rejects when the write failed. Wait for it before anything that reads the new value, e.g. a navigation to a guarded page. With [`actionSignal`](../action-signal/README.md) the write is one action with its own result and error:

```typescript
export class SignInCallback {
  readonly #router = inject(Router);
  readonly token = localStorageSignal<string>('auth', 'token');
  readonly signIn = actionSignal({ request: (token: string) => this.token.set(token) });

  constructor() {
    // The guard of /home reads the new token
    this.signIn.succeeded.pipe(takeUntilDestroyed()).subscribe(() => this.#router.navigateByUrl('/home'));
  }
}
```

- **Ignoring the promise** is fine where nothing depends on the write (`(click)="theme.set('dark')"`). A write that fails then is reported as an unhandled rejection.
- **A write that takes over a second** rejects with a `TimeoutError`, but can still land later: a rejection does not prove that nothing was stored.

### Reading in a Guard

The storage answers its first read asynchronously, and a new signal reads `undefined` until then. In a guard, `await defer()` from `@telperion/js-utils` waits long enough for the **first read** of web storage and cookies:

```typescript
export const signedIn: CanActivateFn = async () => {
  const token = localStorageSignal<string>('auth', 'token');

  await defer();

  return !!token();
};
```

It does not wait for a **write** in progress: the code that writes the value waits for its promise before it navigates, as above.

## Chrome Extension Storage

Extension pages (a new tab page, a popup, an options page) can read `chrome.storage` items as signals from the secondary entry point `@telperion/ng-pack/storage-signals/chrome`. It is separate from `@telperion/ng-pack/storage-signals`, so apps that are no extension never load the `chrome.storage` code.

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideChromeLocalStorage, provideChromeSyncStorage } from '@telperion/ng-pack/storage-signals/chrome';

export const appConfig: ApplicationConfig = {
  providers: [provideChromeSyncStorage(), provideChromeLocalStorage()],
};
```

```typescript
import { Component } from '@angular/core';
import { chromeSyncStorageSignal } from '@telperion/ng-pack/storage-signals/chrome';

@Component({
  selector: 'app-board',
  template: `<p>{{ layout()?.columns ?? 3 }} columns</p>`,
})
export class BoardComponent {
  readonly layout = chromeSyncStorageSignal<{ columns: number }>('board', 'layout');
}
```

| Provider | Signal | Area |
|----------|--------|------|
| `provideChromeSyncStorage()` | `chromeSyncStorageSignal<T>(store, key)` | `chrome.storage.sync`: follows the user to their other browsers (100 KB in all, 8 KB per item, 120 writes a minute) |
| `provideChromeLocalStorage()` | `chromeLocalStorageSignal<T>(store, key)` | `chrome.storage.local`: this device (10 MB, unlimited with `unlimitedStorage`) |
| `provideChromeSessionStorage()` | `chromeSessionStorageSignal<T>(store, key)` | `chrome.storage.session`: in memory until the browser closes |

- **Built on** `ReactiveChromeSyncStorage`, `ReactiveChromeLocalStorage` and `ReactiveChromeSessionStorage` from `@telperion/reactive-storage`. The extension needs the `storage` permission.
- **Layout:** each store is one item of the area, named after the store, holding the store's value as it is (no JSON strings and no app name: the area belongs to the extension). `chromeSyncStorageSignal('board', 'layout')` reads `layout` of the item `board`, so the service worker reads the same data with `new ReactiveChromeSyncStorage().get('board', 'layout')`.
- **Changes from elsewhere:** the signals follow the area's `onChanged` event, so writes from the service worker, other extension pages and (for `sync`) the user's other devices reach them.
- **Timing:** `chrome.storage` answers asynchronously. A signal reads `undefined` until the area has answered; templates render again then. `await defer()` from `@telperion/js-utils`, enough for the first read of web storage in a guard, is not enough here: code that must wait for the stored value reads the area once, e.g. `await firstValueFrom(new ReactiveChromeSyncStorage().get('board', 'layout'))`.
- **When `chrome` is read:** the providers create their storage when the app first injects it, never at import time, so the entry point can be imported where there is no extension API (tests). The typings of this entry point name no `chrome` types; `@types/chrome` is needed only where your own code uses `chrome.*`.

## Server-Side Rendering and Prerendering

`provideLocalStorage()`, `provideSessionStorage()` and `provideCookieStorage()` can stay in an app config that the server uses too (Angular SSR, or SSG with `outputMode: 'static'`). They create their storage with each app instead of when the config is evaluated, and on the server, where there is no `window` or `document`, the storage keeps its values in memory for that render. Signals read `undefined` until something sets them, and nothing written on the server reaches the browser.

```typescript
// app.config.ts, shared by the browser and the server
export const appConfig: ApplicationConfig = {
  providers: [provideLocalStorage('my-app')],
};
```

## What Is Stored

Each store is one item (or cookie) that holds all of its keys as one JSON object. For the app name `my-app`, the store `settings` and the key `theme`:

| Storage | Name | Value |
| --- | --- | --- |
| localStorage, sessionStorage | `my-app/settings` | `{"theme":"dark"}` |
| Cookies | `my-app_settings` | the same JSON, URL-encoded |

- Without an app name, the name is `app`: `app/settings` and `app_settings`.
- A signal does not read an item that your app wrote under another name. To take over such a value, read it once and `set()` it.
- The ~4KB limit of a cookie is for the whole store, not for each key.

## API Reference

### `provideLocalStorage(appName?: string): Provider`

Creates a provider for localStorage integration.

**Parameters:**
- `appName` (optional) - Namespace prefix for all storage keys

**Returns:** Angular Provider

---

### `provideSessionStorage(appName?: string): Provider`

Creates a provider for sessionStorage integration.

**Parameters:**
- `appName` (optional) - Namespace prefix for all storage keys

**Returns:** Angular Provider

---

### `localStorageSignal<T>(store: string, key: string): StorageSignal<T>`

Creates a signal connected to localStorage. Must be called within an injection context.

**Parameters:**
- `store` - Storage namespace/category (e.g., 'settings', 'user')
- `key` - Unique key within the store

**Returns:** `StorageSignal<T>`

---

### `sessionStorageSignal<T>(store: string, key: string): StorageSignal<T>`

Creates a signal connected to sessionStorage. Must be called within an injection context.

**Parameters:**
- `store` - Storage namespace/category (e.g., 'wizard', 'form-data')
- `key` - Unique key within the store

**Returns:** `StorageSignal<T>`

---

### `provideCookieStorage(appName?: string, options?: ReactiveCookieStorageOptions): Provider`

Creates a provider for cookie storage integration.

**Parameters:**
- `appName` (optional) - Namespace prefix for all cookie names
- `options` (optional) - Default cookie options applied to all signals
  - `path` - Cookie path
  - `domain` - Cookie domain
  - `secure` - Require HTTPS
  - `sameSite` - CSRF protection (`'strict'` | `'lax'` | `'none'`)
  - `maxAge` - Expiry time in seconds
  - `expires` - Expiry as Date object

**Returns:** Angular Provider

---

### `cookieStorageSignal<T>(store: string, key: string, options?: ReactiveCookieStorageOptions): StorageSignal<T>`

Creates a signal connected to browser cookies. Must be called within an injection context.

**Parameters:**
- `store` - Storage namespace/category (e.g., 'auth', 'preferences')
- `key` - Unique key within the store
- `options` (optional) - Cookie-specific options that override provider defaults

**Returns:** `StorageSignal<T>`

**Limitations:**
- Maximum ~4KB per cookie (enforced at 4000 bytes)
- A write over the size limit rejects its promise with an error

**Security Best Practices:**
- Use `secure: true` in production (HTTPS only)
- Use `sameSite: 'strict'` for CSRF protection
- Set appropriate `maxAge` for sensitive data
- Never store unencrypted sensitive data

---

### `provideChromeSyncStorage()`, `provideChromeLocalStorage()`, `provideChromeSessionStorage()`: `Provider`

From `@telperion/ng-pack/storage-signals/chrome`. Each provides the storage of one `chrome.storage` area, created once per app when it is first injected. See [Chrome Extension Storage](#chrome-extension-storage).

---

### `chromeSyncStorageSignal<T>()`, `chromeLocalStorageSignal<T>()`, `chromeSessionStorageSignal<T>()`: `(store: string, key: StorageKeyType) => StorageSignal<T>`

From `@telperion/ng-pack/storage-signals/chrome`. A signal of `key` in the item `store` of the area. Reads `undefined` until the area has answered.

---

### `storageSignal<T>(storage: ReactiveStorage, store: string, key: StorageKeyType): StorageSignal<T>`

The factory behind every signal above, for any other `ReactiveStorage` of `@telperion/reactive-storage`. Call it in an injection context. It reads `undefined` until the storage has answered its first read; on a storage that has answered already, it reads the stored value right away.

`StorageKeyType` is `string | Signal<string | undefined> | undefined`: a key given as a signal is followed as it changes. The key is read in the same computation as the stored value (from the store's `lookup()`), so after a change every reader gets the new key's value at once, in the same task, and never the previous key's value.

---

### `StorageSignal<T>`

A signal interface extending Angular's `WritableSignal` with additional storage methods.

**Methods:**
- `()` - Read the current value
- `set(value: T | null | undefined): Promise<void>` - Set a new value
- `update(fn: (value: T | null | undefined) => T | null | undefined): Promise<void>` - Update using a function
- `delete(): Promise<void>` - Remove the value from storage

The promises resolve once the signal reads the new value and reject when the write failed. See [Waiting for a Write](#waiting-for-a-write).

## Storage Organization

The library uses a hierarchical storage structure for all storage types:

```
[appName]:[store]:[key] = value
```

Example:
```typescript
// With provideLocalStorage('my-app')
localStorageSignal<string>('settings', 'theme');
// Creates localStorage key: "my-app:settings:theme"

// With provideSessionStorage('my-app')
sessionStorageSignal<number>('user', 'id');
// Creates sessionStorage key: "my-app:user:id"

// With provideCookieStorage('my-app')
cookieStorageSignal<string>('auth', 'token');
// Creates cookie name: "my-app:auth:token"
```

This organization helps prevent key collisions and makes storage management cleaner.

## Storage Type Comparison

| Feature | localStorage | sessionStorage | Cookies |
|---------|--------------|----------------|---------|
| **Persistence** | Until explicitly cleared | Until tab/window closes | Until expiry (configurable) |
| **Capacity** | ~10MB | ~10MB | ~4KB per cookie |
| **Scope** | All tabs/windows | Single tab/window | All tabs/windows |
| **Server Access** | No | No | Yes (sent with requests) |
| **Best For** | Long-term app state | Per-session state | Auth tokens, small settings |
| **Security** | Client-side only | Client-side only | HttpOnly, Secure, SameSite options |

**When to use:**
- **localStorage**: User preferences, app settings, cached data
- **sessionStorage**: Multi-step forms, temporary UI state, wizard flows
- **cookies**: Authentication tokens, session IDs, small persistent preferences

## TypeScript Support

The library is fully typed with TypeScript generics:

```typescript
// Type-safe signals
const theme = localStorageSignal<'light' | 'dark'>('settings', 'theme');
theme.set('light'); // ✓ OK
theme.set('blue');  // ✗ Type error

const count = localStorageSignal<number>('app', 'count');
count.set(42);      // ✓ OK
count.set('42');    // ✗ Type error

// Complex types
interface User {
  id: number;
  name: string;
}

const user = localStorageSignal<User>('auth', 'currentUser');
user.set({ id: 1, name: 'Alice' }); // ✓ OK
```

## Best Practices

1. **Use dot notation for nested properties** - Access deep object properties directly
   ```typescript
   // Instead of managing the whole object
   const user = localStorageSignal<User>('app', 'user');
   const name = user()?.profile?.name;
   
   // Access nested properties directly
   const userName = localStorageSignal<string>('app', 'user.profile.name');
   const userEmail = localStorageSignal<string>('app', 'user.profile.email');
   ```

2. **Use meaningful store names** - Group related keys together
   ```typescript
   localStorageSignal('user-preferences', 'theme');
   localStorageSignal('user-preferences', 'language');
   ```

3. **Apply defaults when reading** - Do not write them at startup: a new signal reads `undefined` until the storage has answered, so the default would overwrite the stored value
   ```typescript
   const storedTheme = localStorageSignal<string>('settings', 'theme');
   const theme = computed(() => storedTheme() ?? 'light');
   ```

4. **Clean up sensitive data** - Use `delete()` when appropriate
   ```typescript
   onLogout() {
     this.authToken.delete();
   }
   ```

5. **Use sessionStorage for temporary data** - Forms, wizards, temporary state
   ```typescript
   const formDraft = sessionStorageSignal('form', 'draft');
   ```

6. **Use cookies for security-sensitive small data** - Auth tokens with proper options
   ```typescript
   const authToken = cookieStorageSignal<string>('auth', 'token', {
     secure: true,      // HTTPS only
     sameSite: 'strict', // CSRF protection
     maxAge: 3600       // 1 hour expiry
   });
   ```

7. **Mind the cookie size limit** - Keep cookie data under 4KB
   ```typescript
   // Good: Small auth token
   cookieStorageSignal<string>('auth', 'token');
   
   // Bad: Large data (use localStorage instead)
   // cookieStorageSignal<LargeObject>('data', 'large');
   ```

8. **Override cookie options per signal** - Different cookies need different lifetimes
   ```typescript
   // Long-lived preference
   const theme = cookieStorageSignal<string>('prefs', 'theme', {
     maxAge: 31536000 // 1 year
   });
   
   // Short-lived session token
   const token = cookieStorageSignal<string>('auth', 'token', {
     maxAge: 3600 // 1 hour
   });
   ```

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE) © Telperion Technology
