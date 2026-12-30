## Keeping the text

`storedDraft` takes a draft and gives a draft that is kept in a store while it is typed, and put back when it is created again under the same key.

```ts
import { draft, keyValueDrafts, storedDraft } from '@telperion/app-kit/draft';

const store = keyValueDrafts(() => sessionStorage);
const note = storedDraft(draft<Note>({ savedBy: add }), { store, key: 'new-note' });
```

| The text is in | Leaving the page | Closing the tab |
| --- | --- | --- |
| the draft alone | asks | asks |
| a store that is not `permanent` | does not ask | asks |
| a `permanent` store | does not ask | does not ask |

| Store | For |
| --- | --- |
| `keyValueDrafts(storage, { permanent })` | `sessionStorage`, `localStorage`, React Native's `AsyncStorage`: anything with `getItem`, `setItem` and `removeItem` |
| `reactiveDrafts(storage, { permanent })` | a storage of [`@telperion/reactive-storage`](/reactive-storage), e.g. IndexedDB |
| your own | an object with `read(key)` and `write(key, draft \| null)`, which may answer now, with a Promise or with an Observable |

Set `permanent: true` only for a storage that survives closing the tab or the app.

- The text is written 300 ms after the typing pauses (`delay`), and removed once it is saved or discarded.
- What is typed before a slow store answers wins over what it has.
- When the saved value has changed since the text was typed, the text still comes back and the field is in `conflicts`.
- When the store fails, or a value is no JSON (a `File`), the draft does not count as kept, so leaving asks.

Before you turn it on:

- **One key per record**, and per person where people share a device: `note-${user.id}-${item.id}`.
- **Empty the store on sign-out.** The library does not know when that is.
- **Never keep a form with a password** or another secret. The store is readable.
- Two tabs with the same key write over each other: the last one that typed wins.
