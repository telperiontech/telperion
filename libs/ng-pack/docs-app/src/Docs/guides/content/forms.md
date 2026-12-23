## Form logic in the template

The `@telperion/ng-pack/forms` directives sit on a template-driven `<form>` (`FormsModule`). The controls are plain `ngModel`s with a `name`; the form's value goes to the component only through an output, and the component derives everything else from it.

## Valid submits: `(tngValidSubmit)`

Emits `NgForm.value` once on a valid submit. On an invalid one it emits nothing and focuses the first invalid control. Either way every control is marked as touched, so errors show, also one that comes after the submit.

```ts
@Component({
  imports: [FormsModule, ValidSubmitDirective],
  template: `
    <form (tngValidSubmit)="submits.next($event)">
      <input type="email" name="email" ngModel required email />
      <input type="password" name="password" ngModel required />
      <button type="submit" [disabled]="busy()">Sign in</button>
    </form>
  `,
})
export class LoginPage {
  protected readonly submits = new Subject<LoginRequest>();
  protected readonly submission = toSignal(this.submits.pipe(exhaustMap((request) => this.#auth.login(request))), {
    initialValue: { status: 'idle' },
  });
  protected readonly busy = computed(() => this.submission().status === 'pending');
}
```

The value is typed `any`, as `NgForm.value` is: the component that receives it states its type.

## Live values: `(tngValueChange)`

For a form that drives something as it is edited, such as a filter: it emits the form's value on every change, valid or not, and skips a value equal to the last one.

```html
<form (tngValueChange)="filters.next($event)">
  <input type="search" name="actor" ngModel />
</form>
```

## Resetting: `[tngResetOn]`

Resets the form on every emission of an `Observable`, e.g. an [`actionSignal`](./actions)'s `succeeded`. With `tngResetTo="model"`, controls get their `[ngModel]` values back instead of `null`, which suits edit forms.

```html
<form (tngValidSubmit)="save.run($event)" [tngResetOn]="save.succeeded" tngResetTo="model">
  <input name="name" [ngModel]="board().name" required />
</form>
```

`'empty'` reports `null` to `(ngModelChange)`, so a two-way binding is cleared too; `'model'` reports nothing. A control that saves at once can so go back to its value when saving failed:

```html
<form [tngResetOn]="setRole.failed" tngResetTo="model">
  <select name="role" [ngModel]="member().role" (ngModelChange)="setRole.run($event)">…</select>
</form>
```

## Values the server refused: `[tngRejectValue]`

Makes a control invalid while it holds one of the listed values. The error goes once the value is edited, and comes back with the same value.

```ts
readonly takenKeys = foldActions<string[]>([], [
  onFailure(this.create, (keys, error, { key }) => (isConflict(error) ? [...keys, key] : keys)),
]);
```

```html
<input name="key" ngModel required [tngRejectValue]="takenKeys()" tngRejectValueAs="taken" />
```

The form is invalid while the value is there, so list only values that stay refused, and show other failures (no connection, a 500) next to the form.

## Rules of your own: `[tngValidators]`

A list of `ValidatorFn`s on an `ngModel`, an `ngModelGroup` or a `<form>`. The control is validated again when the list changes.

```html
<div ngModelGroup="range" [tngValidators]="[endAfterStart]">…</div>
```

## Checkbox lists: `tngCheckList`

A group of checkboxes as one control whose value is the list of checked values (`['c1', 'c3']`). `required` means at least one is checked.

```html
<fieldset tngCheckList name="collectionIds" [ngModel]="board.collectionIds" required>
  @for (collection of collections(); track collection.id) {
    <label><input type="checkbox" tngCheckOption [value]="collection.id" />{{ collection.name }}</label>
  }
</fieldset>
```

## Rows: `tngModelArray`

The template-driven counterpart of `formArrayName`: each `tngModelItem` row is a group without a name, and the rows become an array in their order on the page.

```html
<div tngModelArray="options">
  @for (option of options(); track option.id) {
    <fieldset tngModelItem>
      <input type="hidden" name="id" [ngModel]="option.id" />
      <input name="name" [ngModel]="option.name" required />
    </fieldset>
  }
</div>
<!-- value: { options: [{ id, name }, …] } -->
```

<!-- demo: forms -->

Submit the empty form to see every error at once and the focus move to the name. A valid board goes to the API, the list reloads and the form resets; a second board with the same name fails with the server's message.

## `<tp-select>` as a control

`SelectValueAccessorDirective` lets `<tp-select>` from `@telperion/elements/select` take `ngModel` like a native `<select>`: a string, or a `string[]` when it is `multiple`. For other values (`true`/`false`, numbers, objects), put `[ngValue]` on the options with `SelectOptionDirective`, as with Angular's `ngValue`, and `[compareWith]` on the select to match objects by id.

With `@telperion/ng-ui`, wrap controls in `<tui-field>`: it reads each control's errors and required state from its `NgModel`.

## `<tp-fan>` as a control

`<tp-fan>` from `@telperion/elements/fan` takes `ngModel` through the same `SelectValueAccessorDirective`. It always has a selection: for a `null` model or a value no option has it selects its first option, and the model takes that value over without marking the control dirty, so `form.value` matches what the fan shows.

```html
<tp-fan name="plan" ngModel>
  <tp-option value="free">Free</tp-option>
  <tp-option value="pro">Professional</tp-option>
</tp-fan>
```

## Fields in a component of their own: `provideParentForm()`

A group of fields used by several forms (an address, a plan's fields for create and edit) can live in its own component. With `viewProviders: [provideParentForm()]`, its `ngModel`s join the form, or the `ngModelGroup`, around its element, so the form's value and validity include them:

```html
<form (tngValidSubmit)="saves.next($event)">
  <input name="name" ngModel required />
  <app-address-fields ngModelGroup="address" />
</form>
```
