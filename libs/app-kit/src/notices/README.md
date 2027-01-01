# @telperion/app-kit/notices

Short messages that go by themselves: "Saved", "Card declined", "Ada removed. Undo".

It keeps the list, the time and the order of the messages, and draws nothing. What a message is, is up to the app: the list never looks into it. It knows no framework, works on the web, on a phone, in a desktop app and in a game, and is built on [RxJS](https://rxjs.dev). Messages that are stored or sent (an inbox, an email, a push) are something else.

```bash
npm install @telperion/app-kit rxjs
```

```ts
import { createNotices, messages, noticesOf } from '@telperion/app-kit/notices';

const notices = createNotices(messages);

notices.show('Saved');
notices.show({ kind: 'error', text: 'Card declined' });

notices.follow(noticesOf(remove, { // remove is an action
  success: ({ input }) => ({ text: `${input.name} removed`, action: { label: 'Undo', run: () => add.run(input) } }),
  failure: ({ error }) => ({ kind: 'error', text: describe(error) }),
}));

notices.list$.subscribe(list => render(list));
```

In Angular, [`@telperion/ng-pack/notices`](https://github.com/telperiontech/telperion/tree/main/libs/ng-pack/notices) is all of this as a signal and a directive. In React, [`@telperion/react-utils`](https://www.npmjs.com/package/@telperion/react-utils) has it as the hooks `useNotices` and `useNoticeList`.

## What a notice is

A model says it, in up to four functions. Only `from` is needed, and its types are the types of the list.

| | | Without it |
| --- | --- | --- |
| `from(input)` | makes a notice of what the app writes | |
| `lasts(notice)` | how long it stays, in milliseconds; `Infinity` until it is closed | 6 seconds |
| `key(notice)` | what makes two notices the same one | every notice is another one |
| `says(notice)` | what a screen reader reads: a text, `{ text, urgent }`, or `null` for nothing | it reads what the list shows |

```ts
interface AppNotice {
  level: 'done' | 'warning';
  textKey: string; // translated where it is drawn, so it changes with the language
  image?: string;
}

const notices = createNotices({
  from: (input: string | AppNotice): AppNotice => (typeof input === 'string' ? { level: 'done', textKey: input } : input),
  lasts: ({ level }) => (level === 'warning' ? 12_000 : 5_000),
  limit: 4,
});
```

`messages` is a model that is ready: `{ kind: 'success' | 'info' | 'error', text, action? }`, and a plain text is a success. An error stays until it is closed, a message with an action for 10 seconds, the others for 6. The same text is shown once, but never two with an action, because each undoes something else. Replace one of its functions with `{ ...messages, lasts: () => 8_000 }`. When you need other kinds, write a model of your own.

## The list

| | |
| --- | --- |
| `list$` | the notices, oldest first: now and after every change |
| `show(input)` | shows one |
| `follow(streams, { until })` | shows what streams emit |
| `dismiss(id)`, `clear()` | closes one; closes all, e.g. when somebody signs out |
| `holdWhile(held$)` | stops the time |
| `spoken$` | what a screen reader has to read; `null` without `says` |

- `limit` is 3. When the list is full, the notice with the **least time left** goes, and never the new one. So an error that stays is not pushed out by four times "Saved".
- A notice with the `key` of one in the list **renews** it: same place, same `id`, new content, new time. "Uploading" becomes "Uploaded".

### What an action has to say

`noticesOf(action, { success, failure })` gives the notices of an [`action`](https://github.com/telperiontech/telperion/tree/main/libs/app-kit/src/action), or of anything with its `settled`. Each is a notice, a function of the result (`{ input, value }` or `{ input, error }`), or `null` for nothing.

Both have to be there. Whether an error is a notice or belongs next to the form is a decision, and here it can be read. When your app always decides the same, say it once:

```ts
const told = <I, V>(action: Action<I, V>, success: string) => noticesOf(action, { success, failure: ({ error }) => asNotice(error) });

notices.follow([told(save, 'Saved'), told(rename, 'Renamed')]);
```

### How long it is followed

`follow` ends with its streams or with its subscription. The notices stay for their time then, because "Saved" is needed most when the page changes. For notices that make sense on one page only, `until` ends both:

```ts
notices.follow(stream$, { until: pageLeft$ });
```

**Undo needs somebody who does it.** An action that ends with its page cannot undo anything on the next one. Keep it in a place that lives longer, or use `until`.

## Time

Each notice has its `time`: `total`, `left`, `endsAt` and `round`. It changes only when something happens (it came, it was held, let go or renewed), so nothing is drawn again for the time.

A progress bar is a CSS animation of `total` milliseconds that is paused while `endsAt` is `null` and starts over with every `round`. A counter asks for steps:

```ts
timeLeft(notice).subscribe(left => (counter.textContent = `Undo (${left / 1000})`)); // 5, 4, 3, …
```

`holdWhile` takes any `Observable<boolean>`, several at once: the app is in the background, the game is paused. The whole list stops, so that nothing moves under a finger. After it, each notice has 2 seconds at least.

## On a web page

```ts
import { noticeList } from '@telperion/app-kit/notices/browser';

// <ol aria-label="Notices"></ol>, whose rows have data-notice="<id>"
noticeList(notices, list, { focusKey: 'F8' }).subscribe();
```

While it is subscribed to:

- Time stops while the pointer is over the list, the keyboard's focus is in it, or the page is hidden.
- A screen reader reads each new notice.
- Escape closes the notice the focus is in. The focus moves to the next one, and after the last back to where it came from. It never moves to a notice by itself.
- `focusKey` brings the focus to the list. There is none unless you name one.

Keep the element on the page while the list is empty: a screen reader reads only what is added to something it knows. `attention(element)` is the pointer and focus part alone, for `holdWhile`.

**Above a modal dialog.** While a `<dialog>` is open with `showModal()`, everything outside it is inert: a list there is behind it, and no `z-index` or `popover` makes it pressable. Draw the same `notices` inside the dialog too. The time is kept here, so it goes on when the dialog closes.
