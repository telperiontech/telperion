## Two copies

While somebody types, the same data is there twice: as it is saved, and as it is being worked on. `draft` keeps both and tells their difference. It draws nothing and saves nothing.

```ts
import { action } from '@telperion/app-kit/action';
import { draft } from '@telperion/app-kit/draft';

const save = action((change: Partial<Item>) => api.patch(id, change));
const title = draft({ saved$: item$, savedBy: save });

title.edit({ title: 'New' });
title.changes$.subscribe(changes => render(changes)); // { title: 'New' }
```

In Angular a form does this by itself: see [Unsaved changes](/ng-pack/guides/unsaved-changes).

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
