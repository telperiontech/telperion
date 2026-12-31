## What the dialog is about

A dialog that asks "Remove Ada?" has to know who it is about, close once the request succeeded, and stay open with the message when it failed. `dialogSignal()` from `@telperion/ng-pack/dialog` holds that as one signal: the item the dialog is about, or `null` while it is closed. `[tngDialog]` shows a dialog element while there is one.

```ts
import { Component } from '@angular/core';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { DialogDirective, dialogSignal } from '@telperion/ng-pack/dialog';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

@Component({
  selector: 'app-members',
  imports: [DialogDirective],
  template: `
    @for (member of members(); track member.id) {
      <button (click)="removing.open(member)">Remove {{ member.name }}</button>
    }

    <dialog [tngDialog]="removing" aria-label="Remove a member">
      @if (removing.shown(); as member) {
        <p>Remove {{ member.name }}?</p>
        @if (remove.message(); as message) {
          <p role="alert">{{ message }}</p>
        }
        <button (click)="removing.close()">Keep</button>
        <button [disabled]="remove.pending()" (click)="remove.run(member.id)">Remove</button>
      }
    </dialog>
  `,
})
export class MembersPage {
  readonly members = fetcherSignal<Member[]>({ url: '/api/members', fallback: [] });

  readonly remove = actionSignal({
    request: (id: string, { http }) => http.delete<void>(`/api/members/${id}`),
    reloads: [this.members],
  });

  readonly removing = dialogSignal<Member>(this.remove);
}
```

<!-- demo: dialog -->

Remove Ada: the server refuses, and the dialog stays open with its message. Close it and remove somebody else: the old message is gone, and the dialog closes by itself.

## With an action

Give `dialogSignal()` the [action](./actions) its dialog runs:

- A success closes the dialog.
- A failure leaves it open, so the user reads `message()` and tries again.
- Opening it resets the action, so an old error does not come back.
- A run that was started for an earlier item does not close the dialog of the next one.

`close()` closes the dialog only. A request in flight goes on.

## The dialog element

`[tngDialog]` works on the native `<dialog>`, and on any element with the same interface (`showModal()`, `close()`, `open` and a `close` event), such as `<tp-dialog>` of [`@telperion/elements`](/elements). It opens the element once the content is rendered, so `autofocus` works in it. When the user closes the element, with `Esc` or a `<form method="dialog">`, the signal is `null` again. Prevent the element's `cancel` event to keep the dialog open on `Esc`.

A dialog component with another interface is bound by hand:

```html
<my-dialog [visible]="removing() !== null" (dismissed)="removing.close()">…</my-dialog>
```

## Fading out

Read `shown()` in the content, not the signal itself. It keeps the item until the closing animation of the element is over, so the text does not vanish from a dialog that is still fading. Without an animation it empties at once.

A native `<dialog>` needs `display` and `overlay` in its transition to fade out at all:

```css
dialog {
  opacity: 0;
  transition: opacity 150ms, display 150ms allow-discrete, overlay 150ms allow-discrete;
}

dialog[open] {
  opacity: 1;
}
```

## With a form

A form inside `@if (dialog.shown(); as …)` is created anew with every opening, so it needs no reset:

```html
<dialog [tngDialog]="changing" aria-label="Change the role">
  @if (changing.shown(); as member) {
    <form (tngValidSubmit)="change.run({ id: member.id, role: $event.role })">
      <input name="role" [ngModel]="member.role" required autofocus aria-label="Role" />
      <button type="submit" [disabled]="change.pending()">Save</button>
    </form>
  }
</dialog>
```

## About nothing in particular

A "New project" dialog has no item. Leave the type out, and `open()` takes no argument. The value is then `undefined` while the dialog is open, so compare with `null`:

```ts
readonly creating = dialogSignal(this.create);
```

```html
<button (click)="creating.open()">New project</button>

<dialog [tngDialog]="creating" aria-label="New project">
  @if (creating.shown() !== null) {
    <form (tngValidSubmit)="create.run($event)">…</form>
  }
</dialog>
```
