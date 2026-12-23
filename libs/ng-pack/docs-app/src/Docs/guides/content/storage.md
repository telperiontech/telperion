## A storage key as a signal

`localStorageSignal()`, `sessionStorageSignal()` and `cookieStorageSignal()` return a `StorageSignal`: a `WritableSignal` of one key, with `delete()` to remove it. Every signal of the same key shows the same value, in every component.

```ts
import { localStorageSignal } from '@telperion/ng-pack/storage-signals';

@Component({
  selector: 'app-theme-toggle',
  template: `<button (click)="toggle()">Theme: {{ theme() ?? 'light' }}</button>`,
})
export class ThemeToggle {
  readonly theme = localStorageSignal<'light' | 'dark'>('settings', 'theme');

  toggle() {
    this.theme.update((theme) => (theme === 'dark' ? 'light' : 'dark'));
  }
}
```

A key that was never set, or was deleted, reads `undefined`.

<!-- demo: storage -->

Both components read the `items` key of the `todos` store. Push and drop items, then hide the second component and show it again: the new instance reads the saved list. Reloading the page keeps it too.

## Waiting for a write

`set()`, `update()` and `delete()` return a promise. It resolves once the value is stored and the signal reads it, and rejects when the write failed. Until then the signal reads the old value, so wait before anything that reads the new one, such as a navigation to a guarded page:

```ts
readonly token = localStorageSignal<string>('auth', 'token');
readonly signIn = actionSignal({ request: (token: string) => this.token.set(token) });
// signIn.succeeded: the guard of the next page reads the token
```

## Setup

Provide each storage once, with an optional app name that prefixes every key:

```ts
providers: [
  provideLocalStorage('my-app'),
  provideSessionStorage('my-app'),
  provideCookieStorage('my-app', { path: '/', secure: true, sameSite: 'strict', maxAge: 86_400 }),
];
```

Each store is one JSON object in the storage, and a key is one of its properties: in localStorage, `localStorageSignal('settings', 'theme')` above is the `theme` property of the `my-app/settings` item.

## Nested values

A dotted key reads and writes one property of a stored object. Each property is its own signal, so a change to one does not touch the others.

```ts
readonly language = localStorageSignal<string>('user', 'preferences.language');
readonly notifications = localStorageSignal<boolean>('user', 'preferences.notifications');
```

## Which storage

| | localStorage | sessionStorage | Cookies |
| --- | --- | --- | --- |
| Lasts | until cleared | until the tab closes | until it expires |
| Seen by | every tab | one tab | every tab, and the server |
| Good for | preferences, settings | wizard steps, drafts | small values the server reads |

The signals are built on [`@telperion/reactive-storage`](/reactive-storage).
