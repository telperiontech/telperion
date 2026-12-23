# @telperion/ng-pack/forms

Helpers that keep template-driven form logic in the template.

## Features

- ✅ **`(tngValidSubmit)`** — emits the form's value only on a valid submit; templates stop repeating `form.valid && submits.next(form.value)`, and forgetting the check can no longer send invalid values
- 👆 **Submits reveal errors** — every control is marked as touched, so fields show their errors even when nothing was edited, and an invalid submit focuses the first invalid control
- 🚫 **`[tngRejectValue]`** — refuses given values, e.g. a key the server answered "already taken" for; the error goes once the value is edited
- 📏 **`[tngValidators]`** — a list of `ValidatorFn`s on an `ngModel`, `ngModelGroup` or `<form>`, which Angular only offers for a `FormControl` in code
- 🔁 **`(tngValueChange)`** — emits the form's value whenever it changes, for forms that drive something live (filters, search); no `(input)` handlers per control and no `NgForm` view query
- 🧹 **`[tngResetOn]`** — resets the form whenever an `Observable` emits, e.g. after a successful `actionSignal` run; no `form.resetForm()` in the component. `tngResetTo="model"` brings back the `[ngModel]` values instead of `null`
- ☑️ **`tngCheckList`** — a group of checkboxes as one control whose value is the list of the checked values (`['a', 'c']`, not `{ a: true, b: false, c: true }`); `required` means at least one checked
- 🎚️ **`<tp-range ngModel>`** — `<tp-range>` from `@telperion/elements/range` as a form control: a number, reported on each move of the user
- 🔽 **`<tp-select ngModel>`** — `<tp-select>` from `@telperion/elements/select` as a form control: a string (single) or `string[]` (multi), or any value with `<tp-option [ngValue]>`, only the user's picks mark it dirty, and `<tui-field>` shows its errors
- 🪭 **`<tp-fan ngModel>`** — `<tp-fan>` from `@telperion/elements/fan` the same way; it always has a selection, and the model follows the option it falls back to, without marking the control dirty
- 🧩 **`provideParentForm()`** — a component's controls join the form around it, for reusable groups of fields (an address, a plan's fields) shared by several forms
- 📋 **`tngModelArray`** — rows of controls as an ordered array (`[{ id, name }, …]`, not an object keyed by row ids), with rows added and removed in the template
- 🌊 **Stream-based** — the outputs are `outputFromObservable` over `NgForm.ngSubmit` and `NgForm.form.valueChanges`; nothing calls `emit()`

## Installation

This is a secondary entry point of `@telperion/ng-pack`. Import from `@telperion/ng-pack/forms`.

```bash
npm install @telperion/ng-pack
```

`@telperion/ng-ui`'s `FieldModule` (1.7+) re-exports the directives of this entry point up to ng-pack 5.4 (all but `SelectValueAccessorDirective`), so components that use `<tui-field>` get them with the same import. Its `<tui-check-group>` is a `tngCheckList` when it has `ngModel`.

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
| `VALID` | Every control is marked as touched, then `tngValidSubmit` emits `NgForm.value` once |
| `INVALID` | Nothing is emitted. Every control is marked as touched and the first invalid, focusable control (in document order) is focused |
| `PENDING` (async validators running) | Nothing happens |

The first invalid control is found through the `ng-invalid` class Angular puts on each `ngModel` element: the first `input`, `select`, `textarea`, `<tp-select>` or `<tp-fan>` (focused through its own `focus()`, which moves to its combobox) or element with a `tabindex` that has it.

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

### Resetting to the model values

An edit form should show the saved values again after a reset, not empty controls. With
`tngResetTo="model"` each control gets the value its `[ngModel]` binds at the time of the reset (a
bare `ngModel` binds `''`):

```html
<form (tngValidSubmit)="save.run($event)" [tngResetOn]="save.succeeded" tngResetTo="model">
  <input name="name" [ngModel]="board().name" required />
</form>
```

If the bound values change after the reset (e.g. a reloaded record), `ngModel` writes them into the
controls as usual. The directive finds the controls by a content query of `NgModel`, so controls
inside child components' own templates get `null`.

### Resets and `(ngModelChange)`

| `tngResetTo` | The controls get | `(ngModelChange)` |
| --- | --- | --- |
| `'empty'` (default) | `null` | reports `null`, as `NgForm.resetForm()` does, so `[(ngModel)]` is cleared too |
| `'model'` | their `[ngModel]` values | reports nothing: the model has these values already |

So a control that saves on `(ngModelChange)` can go back to its value when saving failed, without
saving again:

```html
<form [tngResetOn]="setRole.failed" tngResetTo="model">
  <select name="role" [ngModel]="member().role" (ngModelChange)="setRole.run($event)">…</select>
</form>
```

With `'empty'` the reported `null` would run the action again: don't reset a control to empty on the
failures of an action its own `(ngModelChange)` runs.

### Inputs

| Name | Type | Description |
| --- | --- | --- |
| `[tngResetOn]` | `Observable<unknown> \| null \| undefined` | Resets the form on each emission |
| `tngResetTo` | `'empty' \| 'model'` | The values after a reset: `null` (default), or each control's `[ngModel]` value |

## `RejectValueDirective`

Selector: `[tngRejectValue]` (on a control with `ngModel`, `formControl` or `formControlName`). Exported as `tngRejectValue`.

Makes the control invalid while it holds one of the listed values. Its main use is a value the
server refused, which only the server can know:

```typescript
readonly create = actionSignal({
  request: (role: NewRole, { http }) => http.post<Role>('/api/roles', role),
});

/** The keys the server answered 409 for. */
readonly takenKeys = foldActions<string[]>([], [
  onFailure(this.create, (keys, error, { key }) => (isConflict(error) ? [...keys, key] : keys)),
]);
```

```html
<form (tngValidSubmit)="create.run($event)">
  <input name="key" ngModel required [tngRejectValue]="takenKeys()" tngRejectValueAs="taken" />
</form>
```

- The error is `{ taken: { value: 'admin' } }`: it belongs to the value, so it goes once the value is
  edited and comes back with the same value. In a `<tui-field>` it shows like any validation error,
  worded by `provideFieldMessages({ taken: '"{value}" is taken' })`.
- The refused value comes from the run's input, not from the control, so it is right even when the
  user went on typing while the request ran.
- The form is invalid while the value is there. List only values that stay refused: after a lost
  connection or a 500 the user should be able to send the same value again, so show those next to the
  form (`create.message()`).

`RejectValueDirective.validator(values, errorName?)` gives the same rule as a `ValidatorFn`, for
`[tngValidators]`, a `FormControl` or `addValidators`.

### Inputs

| Name | Type | Description |
| --- | --- | --- |
| `[tngRejectValue]` | `readonly unknown[] \| null \| undefined` | The refused values, always a list (a control's value may be a list itself); compared as JSON |
| `tngRejectValueAs` | `string` | The name of the error; default `'rejected'` |

## `ValidatorsDirective`

Selector: `[tngValidators]` (on a control, an `ngModelGroup` or a `<form>`). Exported as `tngValidators`.

Applies a list of `ValidatorFn`s next to the control's own `required`, `minlength`, …

```typescript
readonly rangeRules = [
  ({ value }: AbstractControl) => (value.start <= value.end ? null : { order: true }),
];
readonly codeRules = computed(() => [startsWith(this.prefix())]);
```

```html
<input name="code" ngModel [tngValidators]="codeRules()" />

<div ngModelGroup="range" [tngValidators]="rangeRules" #range="ngModelGroup">
  <input type="date" name="start" ngModel required />
  <input type="date" name="end" ngModel required />
  @if (range.errors?.['order']) { <p role="alert">The end is before the start.</p> }
</div>
```

The control is validated again whenever the list changes, so derive the list. A signal a rule depends
on is read in the `computed` that makes the list, not inside the rule: reading it there does not
validate again.

### Inputs

| Name | Type | Description |
| --- | --- | --- |
| `[tngValidators]` | `readonly ValidatorFn[] \| null \| undefined` | The rules; `null` for none |

## `CheckListDirective` and `CheckOptionDirective`

Selectors: `[tngCheckList]` (with `ngModel`), `input[type=checkbox][tngCheckOption]` inside it. Exported as `tngCheckList` / `tngCheckOption`.

A group of checkboxes as **one** form control whose value is the list of the checked values. The
component receives `collectionIds: ['c1', 'c3']` and needs no `Object.keys(…).filter(…)`:

```html
<form (tngValidSubmit)="create.run($event)">
  <fieldset tngCheckList name="collectionIds" [ngModel]="board.collectionIds" required>
    <legend>Collections</legend>
    @for (collection of collections(); track collection.id) {
      <label><input type="checkbox" tngCheckOption [value]="collection.id" />{{ collection.name }}</label>
    }
  </fieldset>
  <button type="submit">Create</button>
</form>
```

With `@telperion/ng-ui`, `<tui-check-group name="…" [ngModel]="…">` is the list and shows its error
and required marker like a `<tui-field>`.

### The value

- The checked values in the order of their checkboxes on the page.
- Values written from the model that have no checkbox (yet, e.g. while options load, or an archived
  option) are kept after them, so saving does not drop them.
- `null` (e.g. after `resetForm()`) is the empty list; the control's value stays `null` until a box is checked.
- `[value]` may be any value (compared with `===`); the checkbox's `value` attribute gets its text.

### Validation and state

| Feature | How |
| --- | --- |
| At least one checked | `required` (Angular's `required` treats an empty list as empty) |
| At least / at most _n_ checked | `minlength` / `maxlength` (they measure lists) |
| Touched | when focus leaves the group |
| Disabled | `disabled` on the list disables every checkbox; `disabled` on a checkbox disables that one |
| Invalid submit | `tngValidSubmit` focuses the list's first checkbox |

The checkboxes have no `ngModel` of their own. A group of named boolean controls is still an
`ngModelGroup` of checkboxes with `ngModel`.

## `SelectValueAccessorDirective`

Selectors: `tp-select[ngModel]`, `tp-select[formControl]`, `tp-select[formControlName]`, and the
same for `tp-fan` (see [`<tp-fan>`](#tp-fan) below).

The `ControlValueAccessor` for [`<tp-select>`](../../elements/src/select/README.md) from
`@telperion/elements/select` (9.6 or later), so the web component works in a form like a native
`<select>`. Import the directive next to `FormsModule` (or `@telperion/ng-ui`'s `FieldModule`) and
load the element once (`import '@telperion/elements/select';`, with `CUSTOM_ELEMENTS_SCHEMA` in the
component):

```typescript
import '@telperion/elements/select';
import { Component, CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { SelectValueAccessorDirective } from '@telperion/ng-pack/forms';
import { FieldModule } from '@telperion/ng-ui/form/field';

@Component({
  imports: [FieldModule, SelectValueAccessorDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './camera-picker.html',
})
export class CameraPicker {
  readonly selected = signal<string | null>(null);
}
```

```html
<tui-field label="Camera">
  <tp-select name="camera" [ngModel]="selected" (ngModelChange)="pick($event)" required>
    @for (camera of cameras(); track camera.deviceId) {
      <tp-option [value]="camera.deviceId">{{ camera.label }}</tp-option>
    }
  </tp-select>
</tui-field>
```

`<tui-field>` (from `@telperion/ng-ui/form/field`) shows the required marker, the errors and the focus
ring as for a native control, and names it by its label (`aria-labelledby` on the `<tp-select>`,
which the element forwards to its combobox). Outside a field, a `<label for>` names it.

### The value

| `<tp-select>` | Value |
| --- | --- |
| single-select (`max` 1, the default) | the selected option's `value`, `''` when none |
| multi-select (`max` > 1 or `infinite`) | `string[]` of the selected values, in the order they were picked |

- The model value is written to the element's `value` (a list is joined with `,`); `null` (e.g.
  after `resetForm()`) clears the selection. Values whose `<tp-option>`s are not there yet (e.g.
  devices still loading) are selected as soon as they arrive.
- Only the user's picks (mouse or keyboard) call `onChange`: the element marks them with
  `SelectChangeEvent.userInitiated`, so writing a value never makes the control dirty and
  `(ngModelChange)` fires only for the user.

### Values that are not strings: `[ngValue]`

`SelectOptionDirective` (selector `tp-option[ngValue]`) gives an option a value of any type, as
Angular's `ngValue` does for a native `<option>`: a boolean, a number, an object. The form gets the
picked option's `ngValue` (a list of them for a multi-select), and a value written from the model
selects the option whose `ngValue` matches. Import it next to `SelectValueAccessorDirective`:

```typescript
@Component({
  imports: [FieldModule, SelectValueAccessorDirective, SelectOptionDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './item-filter.html',
})
export class ItemFilter {
  readonly sameId = (a: User | null, b: User | null) => a?.id === b?.id;
}
```

```html
<tp-select name="archived" [ngModel]="false">
  <tp-option [ngValue]="false">Active</tp-option>
  <tp-option [ngValue]="true">Archived</tp-option>
</tp-select>

<tp-select name="owners" max="infinite" [ngModel]="filter().owners" [compareWith]="sameId">
  @for (user of users(); track user.id) {
    <tp-option [ngValue]="user">{{ user.name }}</tp-option>
  }
</tp-select>
```

- Each `[ngValue]` option gets a generated key (`tng-option-<n>`) as its element `value`; the
  accessor turns keys into values for the form, and values into keys for the element.
- A value matches an option by `Object.is`, or by the select's `[compareWith]` (`(optionValue,
  value) => boolean`), e.g. to match objects that were loaded again by their id.
- A value written before its option is there is selected once the option arrives (and keeps the
  user's pick when the options change). Options with a plain `value` keep giving their string, so
  the two kinds can be mixed.

### Validation and state

| Feature | How |
| --- | --- |
| Nothing selected | `required` (an empty string or empty list) |
| Custom errors | any validator directive on the `<tp-select>`, shown by `<tui-field>` |
| Touched | when focus leaves the select, or its list closes |
| Disabled | the form's `disabled` sets the element's `disabled` |
| Invalid submit | `tngValidSubmit` focuses it like any control (focus goes to its combobox) |

### `<tp-fan>`

[`<tp-fan>`](../../elements/src/fan/README.md) from `@telperion/elements/fan` is a single select
whose options fold like a hand fan; it takes the same `ngModel`, `formControl` and
`formControlName`, `[ngValue]` options and `[compareWith]`, and `<tui-field>` labels, describes and
focus-tracks it like a `<tp-select>`. Load it once (`import '@telperion/elements/fan';`). It needs
the `@telperion/elements` release that adds `<tp-fan>`.

```html
<form #form="ngForm" (ngSubmit)="form.valid && submits.next(form.value)">
  <tui-field label="Plan">
    <tp-fan name="plan" ngModel>
      <tp-option value="free">Free</tp-option>
      <tp-option value="pro">Professional</tp-option>
      <tp-option value="team">Team</tp-option>
    </tp-fan>
  </tui-field>
</form>
```

The difference is the empty value: a fan always has a selection while it has options. For a `null`
model (also after `resetForm()`) or a value no option has, it selects its first enabled option, and
the model takes that value over: `form.value` is `{ plan: 'free' }` here. That is no edit: the
control stays pristine and `(ngModelChange)` does not fire, as for a value written by code. The model
also follows the fan when the selected option goes away.

- The element tells the value it settled on with a `tp-value-settle` event; the accessor compares it
  with the model and sets the control's value (`emitModelToViewChange: false`) when they differ.
- A written value waits for its option while there is no option at all (options still loading); once
  options are there, a value none of them has falls back to the first one. Options that arrive
  together (one `@for`) count as one batch.
- `required` only fails while the fan has no option, as it then has no value.

## `RangeValueAccessorDirective`

Selectors: `tp-range[ngModel]`, `tp-range[formControl]`, `tp-range[formControlName]`.

The `ControlValueAccessor` for [`<tp-range>`](../../elements/src/range/README.md) from
`@telperion/elements/range`, so the slider works in a form like a native `<input type="range">`.
Import the directive next to `FormsModule` and load the element once
(`import '@telperion/elements/range';`, with `CUSTOM_ELEMENTS_SCHEMA` in the component):

```typescript
import '@telperion/elements/range';
import { Component, CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RangeValueAccessorDirective } from '@telperion/ng-pack/forms';

@Component({
  imports: [FormsModule, RangeValueAccessorDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <form>
      <label>Volume <tp-range name="volume" min="0" max="100" [ngModel]="volume()"></tp-range></label>
    </form>
  `,
})
export class Mixer {
  readonly volume = signal(40);
}
```

- The value is a number: the element's value, clamped to its bounds and snapped to its step. `null`
  (e.g. from `resetForm()`) puts the slider in the middle, as on a native range; a string from the
  model is read as a number.
- Every `input` of the user (each move of a drag, each key press) reports the new value; a written
  value never marks the control dirty.
- The control is touched when focus leaves the slider, and `disabled` from the form sets the
  element's `disabled` attribute.

## `ModelArrayDirective` and `ModelItemDirective`

Selectors: `[tngModelArray]` (its value is the array's name), `[tngModelItem]` for each row. Exported as `tngModelArray` / `tngModelItem`.

The template-driven counterpart of `formArrayName`: rows of controls become an array, in their order
on the page. A row is like an `ngModelGroup` without a name; its id is one of its controls:

```html
<form (tngValidSubmit)="save.run($event)">
  <div tngModelArray="options">
    @for (option of options(); track option.id) {
      <fieldset tngModelItem>
        <input type="hidden" name="id" [ngModel]="option.id" />
        <input name="name" [ngModel]="option.name" required maxlength="60" />
        <select name="color" [ngModel]="option.color">…</select>
        <input type="checkbox" name="archived" [ngModel]="option.archived" />
      </fieldset>
    }
  </div>
</form>
<!-- (tngValidSubmit) → { options: [{ id, name, color, archived }, …] } -->
```

- Rows keep their validation; an invalid row makes the form invalid, and `tngValidSubmit` focuses its first invalid control.
- Moving, adding and removing rows (an `@for` over changed data) moves, adds and removes their values.
- Rows may hold `ngModelGroup`s and other `tngModelArray`s.
- Validator directives on a row or on the array itself are not applied; validate the rows' controls.
- `tngResetOn` resets the rows' values; the rows stay.

### Rows kept by the directive

To add and remove rows without state in the component, give the start rows to
`[tngModelArrayItems]` and draw `items()`; `add(row)` and `remove(row)` change it:

```html
<div tngModelArray="options" [tngModelArrayItems]="field().options" #rows="tngModelArray">
  @for (option of rows.items(); track option) {
    <fieldset tngModelItem>
      <input type="hidden" name="id" [ngModel]="option.id" />
      <input name="name" [ngModel]="option.name" required />
      <button type="button" (click)="rows.remove(option)">Remove</button>
    </fieldset>
  }
  <button type="button" (click)="rows.add({ id: null, name: '' })">Add an option</button>
</div>
```

`items()` starts again from `[tngModelArrayItems]` whenever that input changes. Track rows by
identity (`track option`): an added row has no id yet.

### API

| Member | Type | Description |
| --- | --- | --- |
| `tngModelArray` | `string` | The array's key in its form or group |
| `[tngModelArrayItems]` | `readonly T[]` | The start rows of `items()` |
| `items()` | `Signal<readonly T[]>` | The start rows with the rows added and removed since |
| `add(row)` / `remove(row)` | `void` | Adds a row at the end / removes a row (compared with `===`) |
| `array` | `FormArray<FormGroup>` | The array's form control |

## `provideParentForm()`

Lets a component's template-driven controls join the form around the component's element, instead of needing a `<form>` of their own. Put it in the component's **`viewProviders`**: the controls of a component's view don't see its `providers`.

```typescript
import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { provideParentForm } from '@telperion/ng-pack/forms';

@Component({
  selector: 'app-address-fields',
  imports: [FormsModule],
  viewProviders: [provideParentForm()],
  template: `
    <input name="street" [ngModel]="address()?.street" required />
    <input name="city" [ngModel]="address()?.city" required />
  `,
})
export class AddressFieldsComponent {
  readonly address = input<Address | null>(null);
}
```

```html
<form (tngValidSubmit)="saves.next($event)">
  <input name="name" ngModel required />
  <app-address-fields ngModelGroup="address" />
</form>
<!-- value: { name, address: { street, city } } -->
```

The controls register with the nearest `<form>` or `ngModelGroup` around the element, so the form's value, validity, `(tngValidSubmit)` and `[tngResetOn]` include them. The component must sit inside a form. It is the same as `{ provide: ControlContainer, useFactory: () => inject(ControlContainer, { skipSelf: true }) }`.
