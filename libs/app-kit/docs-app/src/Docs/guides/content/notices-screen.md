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
