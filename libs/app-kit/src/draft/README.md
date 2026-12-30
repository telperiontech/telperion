# @telperion/app-kit/draft

What somebody typed and has not saved, and whether the place it was typed in may be left.

An app that lets people write needs the same few answers everywhere: is there anything unsaved, what exactly, is it being saved right now, may this page close, and is the text still there tomorrow. `draft` keeps two copies of the same data, the saved one and the one being worked on, and tells their difference. Leaving and keeping are built on that. It draws nothing and knows no framework, no router and no form. It works on the web, on a phone (React Native) and in a desktop app, and is built on [RxJS](https://rxjs.dev).

```bash
npm install @telperion/app-kit rxjs
```

```ts
import { action } from '@telperion/app-kit/action';
import { createDrafts, draft } from '@telperion/app-kit/draft';

const save = action((change: Partial<Item>) => api.patch(id, change));
const title = draft({ saved$: item$, savedBy: save });
const drafts = createDrafts({ ask: labels => showAlert(`Not saved yet: ${labels.join(', ')}`) });

drafts.add(title, { label: 'Title' });

title.edit({ title: 'New' });
title.changes$.subscribe(changes => render(changes)); // { title: 'New' }

drafts.leave().subscribe(leaves => leaves && goBack());
```

In Angular, [`@telperion/ng-pack/draft`](https://github.com/telperiontech/telperion/tree/main/libs/ng-pack/draft) is all of this as a form directive and a route guard.

## A draft

The value is an object, compared **field by field**. A single field is an object with one: `{ title }`.

| Member | |
| --- | --- |
| `state$` | the state now and after every change, see below |
| `value$`, `changes$` | the working copy; the typed values that differ from the saved ones |
| `edit(values)` | the person typed these |
| `discard()` | drops what was typed |
| `reset(values)` | these fields were replaced from outside and are saved as they are |
| `restore(typed)` | puts typed fields back; `storedDraft` does it |
| `keep()` | writes to the store now; does nothing without one |
| `dispose()` | ends it: a draft follows its sources from the start until then |

| State | |
| --- | --- |
| `value`, `changes` | as above |
| `unsaved` | whether there are changes |
| `pending`, `sending` | whether they are being saved, and which fields |
| `conflicts` | typed fields whose saved value has changed since the typing started, e.g. by a colleague |
| `restored`, `kept` | whether text came back from a store; whether all of it is kept in one, for the `session` or `permanent` |

- A new value of `saved$` updates the fields nobody typed in. Typed text stays. `null` and `undefined` mean that the saved copy is not known yet.
- Without `saved$` something new is being written.
- `null`, `undefined`, `''`, `false` and an empty list are the same: nothing is filled in. Emptying a filled field is a change.
- Text that is typed back to the saved value is no change.

### Saving

A draft saves nothing. It follows the action that does, `savedBy`: an `action`, or anything with its `started` and `settled`.

- A run that succeeds makes saved **what it sent**. What was typed since stays unsaved.
- A run that fails changes nothing.
- When the server's answer differs from what was sent (`cli` becomes `CLI`), the answer in `saved$` wins, before or after the run ends.

What a run sent are the fields its input has by name: `save.run({ title })` sends the title and nothing else. So an action may also save other things without making this text count as saved. An input of another shape needs `sent`:

```ts
const rename = action((title: string) => api.rename(id, title));
const title = draft<Item, string>({ saved$: item$, savedBy: rename, sent: title => ({ title }) });
```

Give the action the values as they were typed, and trim or convert them in its work. A trimmed input is not what the field holds.

## Leaving

`createDrafts` is a group: the drafts of one place that is left as a whole. Whoever leaves it asks `leave()` first.

1. Drafts that save by themselves are saved (`flush`), and drafts with a store are written to it.
2. It waits for them, up to `patience` (2 seconds).
3. It asks about what would still be lost. Nothing would: it says `true` without asking.

When the save ends while the question is open, `leave()` says `true` and unsubscribes from `ask`. Return an Observable from `ask` that closes the question then.

```ts
drafts.add(title, { label: 'Title', flush: () => save.run(changes) }); // a field that saves by itself
drafts.add(note, { label: () => `Note for ${name()}` });               // read when the question comes up
```

`add` returns a function that removes the draft again. It takes anything with a `state$` of `{ unsaved, pending, kept }`.

A part of a page that closes on its own, such as a panel, gets a group of its own: `createDrafts({ parent: drafts })`. A group answers for itself and the groups below it, not for those above or beside it. The parent asks when the group has no `ask`.

### Closing the browser's tab

```ts
import { holdTab } from '@telperion/app-kit/draft/browser';

holdTab(drafts).subscribe();
```

The browser asks, in its own words, only while something would be lost. When the page is hidden, everything is flushed, which is an extra chance and no guarantee. In React Native call `drafts.flush()` when the app goes to the background.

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
| `reactiveDrafts(storage, { permanent })` | a storage of [`@telperion/reactive-storage`](https://www.npmjs.com/package/@telperion/reactive-storage), e.g. IndexedDB |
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
