# @telperion/ng-pack/notices

Short messages that go by themselves, such as "Saved", as a signal: a list you draw, notices that come from actions, and a directive for time, keyboard and screen readers. The behaviour comes from [`@telperion/app-kit/notices`](https://github.com/telperiontech/telperion/tree/main/libs/app-kit/src/notices); it brings no design.

## Quick start

```typescript
import { Component, inject, Injectable } from '@angular/core';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { messages, NoticesDirective, noticesOf, noticesSignal } from '@telperion/ng-pack/notices';

@Injectable({ providedIn: 'root' })
export class Toasts {
  readonly notices = noticesSignal(messages);
}

/** Once in the app, next to the router outlet */
@Component({
  selector: 'app-toasts',
  imports: [NoticesDirective],
  template: `
    <ol [tngNotices]="notices" aria-label="Notices">
      @for (notice of notices(); track notice.id) {
        <li [attr.data-notice]="notice.id" [class]="notice.content.kind">
          {{ notice.content.text }}
          @if (notice.content.action; as action) {
            <button type="button" (click)="action.run(); notices.dismiss(notice.id)">{{ action.label }}</button>
          }
          <button type="button" (click)="notices.dismiss(notice.id)" aria-label="Close">×</button>
        </li>
      }
    </ol>
  `,
})
export class ToastsComponent {
  readonly notices = inject(Toasts).notices;
}

/** Any page */
@Component({ template: '…' })
export class ProfilePage {
  readonly rename = actionSignal({
    request: (name: string, { http }) => http.patch<void>('/api/profile', { name }),
  });

  constructor() {
    inject(Toasts).notices.follow(noticesOf(this.rename, {
      success: 'Saved',
      failure: ({ message }) => ({ kind: 'error', text: message }),
    }));
  }
}
```

## `noticesSignal(options)`

A signal of the notices, oldest first, with the methods next to it: `show(input)`, `follow(streams, options)`, `dismiss(id)`, `clear()` and `holdWhile(held$)`.

| Option | |
| --- | --- |
| `from` | makes a notice of what the app writes; its types are the types of the list |
| `lasts` | how long it stays, in milliseconds; `Infinity` until it is closed. 6 seconds by default |
| `key` | what makes two notices the same one: the second renews the first in its place |
| `says` | what a screen reader reads; by default what the list shows |
| `limit` | how many there are, 3 by default. When it is full, the one with the least time left goes |

`messages` is a model that is ready: a text or `{ kind: 'success' | 'info' | 'error', text, action? }`. For translated texts, images or other kinds write your own, see [What a notice is](https://github.com/telperiontech/telperion/tree/main/libs/app-kit/src/notices#what-a-notice-is).

## `noticesOf(action, { success, failure })`

What an `actionSignal` has to say each time a run ends. `success` and `failure` are both needed, and each is a notice, a function of the result, or `null` for nothing:

```typescript
toasts.follow([
  noticesOf(this.save, { success: 'Saved', failure: ({ message }) => ({ kind: 'error', text: message }) }),
  noticesOf(this.invite, { success: ({ value }) => `Invited ${value.email}`, failure: null }), // the form shows its error
  noticesOf(this.remove, {
    success: ({ input }) => ({ text: `${input.name} removed`, action: { label: 'Undo', run: () => this.members.add.run(input) } }),
    failure: ({ message }) => ({ kind: 'error', text: message }),
  }),
]);
```

`message` is the error in the words of the action: its `errors`, and those of the app (`provideErrorMessages`).

It ends with the component. A run of an action that lives longer, in a service, is still waited for: "Saved" is said on the page somebody went to.

## How long a notice lives

A notice stays for its time, also on the next page. When it makes sense on this page only:

```typescript
toasts.follow(stream$, { until: 'destroyed' });
```

- `until` also takes an Observable.
- `follow` ends with its streams. End one of your own with `takeUntilDestroyed()`.
- **Undo** needs an action that is still there. Keep it in a service, or use `until: 'destroyed'`: an `actionSignal` of a component ends with it.
- Call `clear()` when somebody signs out.

## `[tngNotices]`

On the element that draws the notices. Give each row `[attr.data-notice]="notice.id"`, and do not put the element in an `@if`: a screen reader reads only what is added to something it knows.

- Time stops while the pointer is over it, the keyboard's focus is in it, or the page is hidden. After it, 2 seconds are left at least.
- A screen reader reads each new notice.
- Escape closes the notice the focus is in, and the focus moves to the next one, or back where it came from.
- `focusKey="F8"` brings the focus to the list from anywhere. There is no key by default.

A list outside a dialog opened with `showModal()`, such as [`[tngDialog]`](https://github.com/telperiontech/telperion/tree/main/libs/ng-pack/dialog), is inert: it is behind the dialog and cannot be pressed. Put `<app-toasts />` inside the dialog too. Both draw the same notices.

## Showing the time

```html
<div class="bar"
  [style.animation-duration.ms]="notice.time.total"
  [style.animation-play-state]="notice.time.endsAt ? 'running' : 'paused'"></div>

<button>Undo ({{ (notice | tngTimeLeft | async)! / 1000 }})</button>
```

`notice.time` changes only when something happens to the notice. `round` counts how often it was renewed: track a bar by it to start the animation over. `tngTimeLeft` counts in steps of a second, or of its argument in milliseconds.
