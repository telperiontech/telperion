# @telperion/ng-pack/draft

Typed text that does not get lost: a directive for template-driven forms, a route guard, and the question in your own window. The behaviour comes from [`@telperion/app-kit/draft`](https://github.com/telperiontech/telperion/tree/main/libs/app-kit/src/draft); it brings no design.

## Quick start

```typescript
import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { DraftDirective, Drafts } from '@telperion/ng-pack/draft';
import { ValidSubmitDirective } from '@telperion/ng-pack/forms';

@Component({
  imports: [FormsModule, DraftDirective, ValidSubmitDirective],
  template: `
    <form tngDraft="Profile" [savedBy]="save" (tngValidSubmit)="save.run($event)">
      <input name="name" [ngModel]="profile().name" required />
      <button>Save</button>
    </form>
  `,
})
export class ProfilePage {
  readonly profile = input.required<Profile>();
  readonly save = actionSignal({
    request: (profile: Profile, { http }) => http.put<void>('/api/profile', profile),
  });
}

export const routes: Routes = [
  { path: 'profile', ...Drafts.guard(), component: ProfilePage },
];
```

Leaving the page with typed text asks first, and so does closing the tab. After a successful save nothing asks, also when the app navigates in that moment.

## `[tngDraft]`

On a `<form>`. Its value is what the form is, for the question.

| Input | |
| --- | --- |
| `savedBy` | the action that saves the form: an `actionSignal`, or an `action` of `@telperion/app-kit` |
| `draftKey` | keeps the text in the store under this key, see [below](#keeping-the-text) |

| `#draft="tngDraft"` | |
| --- | --- |
| `draft.unsaved()` | whether there is typed text that is not saved |
| `draft.restored()` | whether text came back from the store; a field that is typed in again does not count anymore |
| `draft.conflicts()` | restored fields whose saved value has changed meanwhile, by path: `['title', 'address.city']` |
| `draft.discard()` | gives the fields their saved values back |

- **What the page writes is saved, what the person types is not.** A new `[ngModel]` value or a reset (`[tngResetOn]`) is no unsaved text. Text typed back to the saved value is none either.
- When a run of `savedBy` succeeds, what the form held at that submit is saved. What was typed since stays unsaved. The input of the action can have any shape.
- When it fails, everything stays unsaved.
- A field that has nothing unsaved becomes `pristine` again, so `ng-dirty` means "differs from what is saved".
- A code change of a field that should count as the person's own, such as a suggestion they accepted: mark the control dirty before you set its value.
- `tngModelArray` is one field. Rows added and removed with its `add()` and `remove()` count as typed.

A new `[ngModel]` value replaces typed text in the same field, as Angular always does. Bind a value that changes by itself (polling, live updates) only where that is meant.

## `Drafts.guard(...queryParams)`

```typescript
{ path: 'settings', ...Drafts.guard(), component: SettingsPage }
{ path: 'views/:viewId', ...Drafts.guard('item', 'new'), component: ViewPage } // also when ?item= or ?new= changes
```

It gives the route `canDeactivate` and `runGuardsAndResolvers`: its guards and resolvers run again when its path or one of the named query params changes, and not for others. A route with settings of its own takes them apart:

```typescript
const guard = Drafts.guard('item');

{ path: 'views/:viewId', canDeactivate: [...guard.canDeactivate, other], runGuardsAndResolvers: guard.runGuardsAndResolvers, component: ViewPage }
```

When what the text is about is gone (the item was deleted, the person left the team), leave without a question:

```typescript
router.navigate(['..'], { info: Drafts.DROP });
```

A navigation that is stopped by another guard after the person agreed to leave loses nothing.

## The question

Without anything else the browser's `confirm` asks. For a window of your own, call `draftQuestion()` in a component of the app's shell:

```typescript
@Component({
  selector: 'app-draft-question',
  imports: [DialogDirective],
  template: `
    <dialog [tngDialog]="question">
      @if (question.shown(); as labels) {
        <p>Not saved yet: {{ labels.join(', ') }}</p>
        <button (click)="question.leave()">Discard</button>
        <button autofocus (click)="question.close()">Keep editing</button>
      }
    </dialog>
  `,
})
export class DraftQuestionComponent {
  readonly question = draftQuestion();
}
```

It is a `dialogSignal` of [`@telperion/ng-pack/dialog`](https://github.com/telperiontech/telperion/tree/main/libs/ng-pack/dialog) with one more method, `leave()`. Closing it, also with `Esc`, means "keep editing". It closes by itself when everything got saved in the meantime.

## `provideDrafts(options)`

`Drafts` works without it. It takes:

| Option | |
| --- | --- |
| `store` | where forms with a `draftKey` keep their text |
| `ask` | asks when no component with a `draftQuestion()` is there; `labels => confirm('…')` to word it |
| `patience` | how long leaving waits for a save that is going on; 2000 ms |
| `parent` | the group this one is a part of |

### Keeping the text

```typescript
import { keyValueDrafts } from '@telperion/app-kit/draft';

provideDrafts({ store: keyValueDrafts(() => sessionStorage) });
```

```html
<form tngDraft="Profile" [draftKey]="'profile-' + id()" [savedBy]="save" #draft="tngDraft" (tngValidSubmit)="save.run($event)">
  @if (draft.restored()) {
    <p>Your text from last time is back. <button type="button" (click)="draft.discard()">Discard</button></p>
  }
  …
</form>
```

The text is written while it is typed, and is back when the form is there again. Leaving the page does not ask then, as nothing is lost. A form whose key changes shows another record: the text of the first one stays in the store under its key.

Read [what to know before you turn it on](https://github.com/telperiontech/telperion/tree/main/libs/app-kit/src/draft#keeping-the-text): one key per record and person, empty the store on sign-out, never for a password. Changed rows of a `tngModelArray` cannot be put back, so leaving asks about them.

### A part of a page

A panel that closes without a navigation gets a group of its own, and asks it before it closes:

```typescript
@Component({ providers: [provideDrafts()], … })
export class PanelComponent {
  readonly #drafts = inject(Drafts);
  readonly closes = new Subject<void>();
  readonly closed = outputFromObservable(this.closes.pipe(exhaustMap(() => this.#drafts.leave()), filter(Boolean)));
}
```

Leaving the page asks about the panel too. `provideDrafts({ parent: null })` is for what stays when the page is left, such as a chat box in the app's shell.

### Micro frontends

A remote has an injector of its own, so it gets the shell's group in its context: `provideDrafts({ parent: context.drafts })`, with `inject(Drafts).group` on the shell's side. The shell then asks about the forms of its remotes. Without it a remote guards its own navigations and the tab.

## What is no form

A field that saves by itself, an editor, a drawing: `add` takes signals.

```typescript
inject(Drafts).add({
  label: 'Title',
  unsaved: this.changed,
  pending: this.save.pending,
  flush: () => this.commit(), // called before the page is left, and when the tab is hidden
});
```

A `draft()` of `@telperion/app-kit` goes to the group: `inject(Drafts).group.add(title, { label: 'Title' })`.

## In a test

Nobody clicks, so let `ask` answer: `provideDrafts({ ask: () => of(true), patience: 0 })`. While the question is open the navigation is not over, so do not await `whenStable()` before you answer it.
