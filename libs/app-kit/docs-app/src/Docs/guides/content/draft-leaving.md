## May this be left?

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
