# @telperion/ng-pack/dialog

The state of a dialog as a signal, and a directive that binds it to a dialog element. No design and no component: it works with the native `<dialog>`, with elements that have the same interface, and with a dialog of your own.

## Motivation

A dialog that asks "Remove Ada?" needs to know who it is about, close after the request succeeds, stay open with the message when it fails, not show the old message the next time, and keep its text while it fades out. Written by hand, that is a handful of signals set in different methods.

## Quick start

```typescript
import { Component } from '@angular/core';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { DialogDirective, dialogSignal } from '@telperion/ng-pack/dialog';

@Component({
  imports: [DialogDirective],
  template: `
    @for (member of members(); track member.id) {
      <button (click)="removing.open(member)">Remove {{ member.name }}</button>
    }

    <dialog [tngDialog]="removing">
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
  readonly remove = actionSignal({
    request: (id: string, { http }) => http.delete<void>(`/api/members/${id}`),
  });
  readonly removing = dialogSignal<Member>(this.remove);
}
```

## `dialogSignal`

`dialogSignal<T = void>(action?: DialogAction, injector?: Injector): DialogSignal<T>`

| Member | |
| --- | --- |
| `dialog()` | the target while the dialog is open, `null` while it is closed |
| `dialog.shown()` | the target for the content: the same, but it stays until the dialog has left the screen |
| `dialog.open(target)` | opens it, or gives an open dialog another target; resets the action |
| `dialog.close()` | closes it, a [`queryDialog`](../router/README.md#querydialog) once its route agrees; a request in flight goes on |

With an `action` (any `actionSignal`):

- a success closes the dialog
- a failure leaves it open, so `message()` can be shown in it and the user can try again
- a run that was started for an earlier target does not close it

Without a target (`dialogSignal(this.create)`, for "New project"), `open()` takes no argument. The target is `undefined` then, so check `dialog() !== null` rather than its truth.

## `[tngDialog]`

Put it on the dialog element with the state. It calls `showModal()` once the content for the target is rendered, and `close()` when the state closes. When the user closes the element, the state closes:

- `Esc`, a click on the backdrop and `requestClose()` call `close()` of the state, and the element follows it. To keep the dialog open, prevent the `cancel` event: `(cancel)="$event.preventDefault()"`. The element's `returnValue` stays as it was.
- A `form[method=dialog]`, and a dismissal that the browser does not let the page hold back, close the element first. It is shown again if the state stays open.

The element needs the interface of the native `<dialog>`: `showModal()`, `close()`, `open` and a `close` event, and a cancelable `cancel` event if it can be dismissed. `<tp-dialog>` of `@telperion/elements` has it.

### Content that stays while the dialog fades out

Read `shown()` in the dialog's content. It keeps the target until the closing animations and transitions of the element are over, and empties at once when there are none. Endless animations are not waited for. A closing transition of a native `<dialog>` needs `display` and `overlay` in it:

```css
dialog { opacity: 0; transition: opacity 150ms, display 150ms allow-discrete, overlay 150ms allow-discrete; }
dialog[open] { opacity: 1; }
```

## With a form

The form lives in `@if (dialog.shown(); as …)`, so every opening starts with a new one:

```html
<dialog [tngDialog]="changing">
  @if (changing.shown(); as member) {
    <form (tngValidSubmit)="change.run({ id: member.id, role: $event.role })">
      <input name="role" [ngModel]="member.role" required autofocus />
      <button type="submit" [disabled]="change.pending()">Save</button>
    </form>
  }
</dialog>
```

## With an address

[`queryDialog`](../router/README.md#querydialog) of `@telperion/ng-pack/router` is a `dialogSignal` whose target is a query parameter, so the open dialog can be linked to and Back closes it.

## With a dialog of your own

Any other dialog component is bound by hand, to the state and to `close()`:

```html
<my-dialog [visible]="removing() !== null" (dismissed)="removing.close()">…</my-dialog>
```

Nothing reports an animation then: `shown()` empties with the state.
