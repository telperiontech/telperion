## A provider and a hook

`LocalStorageContextProvider` creates one reactive storage over `localStorage` (from `@telperion/reactive-storage`) for the components below it. `useLocalStorage(storeName, key, defaultValue)` reads a key of a store as state, and returns what changes it.

```tsx
import { LocalStorageContextProvider, useLocalStorage } from '@telperion/react-utils/storage/local-storage';

<LocalStorageContextProvider appName="my-app">
  <App />
</LocalStorageContextProvider>

const [theme, setTheme] = useLocalStorage<'light' | 'dark'>('settings', 'theme', 'light');
```

Each store is saved as one JSON entry, `<appName>/<storeName>`, so all keys of a store are read and written together. `SessionStorageContextProvider` and `useSessionStorage` do the same over `sessionStorage`, which lasts as long as the tab.

## Every component sees the change

The hook returns `[value, set, operations]`. A change made through any of them reaches every component that reads the same key through the same provider.

| Operation | What it does |
| --- | --- |
| `set(value)` | Replaces the key's value |
| `patch(partial)` | Merges an object into the key's object value |
| `push(...items)` | Appends items to the key's list |
| `drop(item)` | Removes an item from the key's list |
| `delete()` | Removes the key |

<!-- demo: storage -->

Remounting the provider creates a new storage instance: it reads the list back from `localStorage`. The demo runs in a frame on the docs site's own origin, under the `react-utils-demo` namespace, and never touches the site's data.

## What is not observed

Changes made in other tabs, or through another storage instance of the same app, reach the hook too (for `sessionStorage`: inside the same tab only). One provider per app near the root is still enough for every component.
