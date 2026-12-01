# @telperion/ng-pack/forms

Helpers that keep template-driven form logic in the template.

## Features

- ✅ **`(tngValidSubmit)`** — emits the form's value only on a valid submit; templates stop repeating `form.valid && submits.next(form.value)`, and forgetting the check can no longer send invalid values
- 👆 **Invalid submits reveal errors** — every control is marked as touched, so fields show their errors even when nothing was edited, and the first invalid control is focused
- 🔁 **`(tngValueChange)`** — emits the form's value whenever it changes, for forms that drive something live (filters, search); no `(input)` handlers per control and no `NgForm` view query
- 🧹 **`[tngResetOn]`** — resets the form whenever an `Observable` emits, e.g. after a successful `actionSignal` run; no `form.resetForm()` in the component
- 🌊 **Stream-based** — the outputs are `outputFromObservable` over `NgForm.ngSubmit` and `NgForm.form.valueChanges`; nothing calls `emit()`

## Installation

This is a secondary entry point of `@telperion/ng-pack`. Import from `@telperion/ng-pack/forms`.

```bash
npm install @telperion/ng-pack
```

`@telperion/ng-ui`'s `FieldModule` re-exports `ValidSubmitDirective` and `ValueChangeDirective`, so components that use `<tui-field>` get them with the same import.

## `ValidSubmitDirective`

Selector: `form[tngValidSubmit]` (it needs `NgForm` on the same `<form>`, i.e. `FormsModule`). Exported as `tngValidSubmit`.

```typescript
import { Component, computed } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ValidSubmitDirective } from '@telperion/ng-pack/forms';
import { exhaustMap, Subject } from 'rxjs';

@Component({
  imports: [FormsModule, ValidSubmitDirective],
  template: `
    <form #form="ngForm" (tngValidSubmit)="submits.next($event)">
      <input type="email" name="email" ngModel autocomplete="username" required email />
      <input type="password" name="password" ngModel autocomplete="current-password" required />
      <button type="submit" [disabled]="busy()">Sign in</button>
    </form>
  `,
})
export class LoginPage {
  /** The form's value on each valid submit; the template owns the fields. */
  protected readonly submits = new Subject<LoginRequest>();
  protected readonly submission = toSignal(this.submits.pipe(exhaustMap(request => this.#auth.login(request))), { initialValue: { status: 'idle' } });
  protected readonly busy = computed(() => this.submission().status === 'pending');
}
```

### What happens on submit

| Form status at submit | Result |
| --- | --- |
| `VALID` | `tngValidSubmit` emits `NgForm.value` once |
| `INVALID` | Nothing is emitted. Every control is marked as touched and the first invalid, focusable control (in document order) is focused |
| `PENDING` (async validators running) | Nothing happens |

The first invalid control is found through the `ng-invalid` class Angular puts on each `ngModel` element: the first `input`, `select`, `textarea` or element with a `tabindex` that has it.

### The value

The emitted value is `NgForm.value` as it is, typed `any` like `NgForm.value`. The directive does not check it:

- **Values** are checked by the controls' validators (`required`, `email`, `min`, `max`, `type="number"`, …): a form whose controls are invalid emits nothing.
- **Its type** is stated by the component that receives it, e.g. a `Subject<LoginRequest>`. That the template's controls (`name`, start values such as `[ngModel]="false"` on a checkbox) match it is the developer's job, not a runtime check.
- **Conversions** (a form value into an API request, e.g. a number into a string) happen in the component, where the value is used, e.g. a `map` on the subject.

Disabled controls are left out of `NgForm.value`.

### Outputs

| Name | Type | Description |
| --- | --- | --- |
| `(tngValidSubmit)` | `any` (`NgForm.value`) | The form's value on each valid submit |

## `ValueChangeDirective`

Selector: `form[tngValueChange]` (it needs `NgForm` on the same `<form>`). Exported as `tngValueChange`.

For a form that drives something live, such as a filter: the template hands the form's value over on each change, and the component derives from it.

```typescript
@Component({
  imports: [FormsModule, ValueChangeDirective],
  template: `
    <form (tngValueChange)="filters.next($event)">
      <select name="source" [ngModel]="''">
        <option value="">all</option>
        <option value="api">api</option>
      </select>
      <input type="search" name="actor" ngModel />
    </form>
  `,
})
export class AuditPage {
  protected readonly filters = new Subject<AuditFilter>();
  readonly #query = toSignal(this.filters.pipe(debounceTime(250), map(toQuery)), { initialValue: toQuery({}) });
  protected readonly entries = fetcherSignal<AuditEntry[]>({ url: '/api/audit', queryParams: this.#query, fallback: [] });
}
```

### What it emits

- `NgForm.value` on each change of a control's value: typed by the user, or set from the model, including the start values controls get from `[ngModel]`.
- Not a value equal (compared as JSON) to the one emitted before.
- Whatever the form's validity: a filter applies what is typed. Use `(tngValidSubmit)` for values that must be valid.

The value is typed `any` like `NgForm.value`; the receiving component states its type and debounces it where that suits the use.

### Outputs

| Name | Type | Description |
| --- | --- | --- |
| `(tngValueChange)` | `any` (`NgForm.value`) | The form's value whenever it changes |

## `ResetOnDirective`

Selector: `form[tngResetOn]` (it needs `NgForm` on the same `<form>`). Exported as `tngResetOn`.

```html
<form (tngValidSubmit)="invite.run($event)" [tngResetOn]="invite.succeeded">
  <input type="email" name="email" ngModel required email />
  <button type="submit">Invite</button>
</form>
```

Each emission of the bound `Observable` calls `NgForm.resetForm()`: controls get `null` values and become
pristine and untouched, and the form is no longer submitted. The emitted values are ignored; `null` or
`undefined` binds nothing. When the bound stream changes, the directive follows the new one.

### Inputs

| Name | Type | Description |
| --- | --- | --- |
| `[tngResetOn]` | `Observable<unknown> \| null \| undefined` | Resets the form on each emission |
