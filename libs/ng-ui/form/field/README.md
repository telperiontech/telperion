# @telperion/ng-ui/form/field

`FieldComponent` (selector `tui-field`), `CheckFieldComponent` (`tui-check-field`),
`ChoiceFieldComponent` (`tui-choice-field`), `CheckGroupComponent` (`tui-check-group`) and
`FieldModule`.

```ts
import { FieldModule } from '@telperion/ng-ui/form/field';
```

The fields are **not** standalone — import `FieldModule` to declare them.

## Projected inputs

The field styles its direct child control (no border/outline, full width,
`px-3 py-2` padding) when that child either:

- is bound with `ngModel` — matched through Angular's `ng-*` state classes, or
- carries the `tui-field-input` attribute — for controls without `ngModel`.

```html
<!-- With ngModel: styling, validation, errors and the required marker -->
<tui-field label="Email">
  <input type="email" name="email" ngModel required email />
</tui-field>

<!-- Without ngModel: opt in to styling with tui-field-input -->
<tui-field label="Search">
  <input tui-field-input type="search" [value]="query" (input)="query = $any($event.target).value" />
</tui-field>
```

These control styles have no specificity (they sit in `:where()`), so a
utility class on the control overrides them without `!important`:

```html
<tui-field label="Amount">
  <input type="number" name="amount" ngModel class="px-1 text-right" />
</tui-field>
```

`tui-check-field` does not style its control: checkboxes and radios keep their
native size, and the label text next to them needs no padding. Its `label` is
drawn next to the control; for richer text, leave `label` out and project it:

```html
<tui-check-field label="Only gaps">
  <input type="checkbox" name="gapsOnly" ngModel />
</tui-check-field>

<tui-check-field>
  <input type="checkbox" name="terms" ngModel required />
  <span>I accept the <a href="/terms">terms</a></span>
</tui-check-field>
```

`tui-check-group` gathers check fields under a legend that looks like a field's
label, with an optional hint under the group. It holds no control of its own:
put `ngModelGroup` on it to collect its checkboxes under one key. The group's
hint replaces the hints of its checkboxes: their info line is hidden unless one
shows an error, so they sit close together.

```html
<tui-check-group label="Deploy" hint="Once the version is published" ngModelGroup="deploy">
  <tui-check-field label="staging"><input type="checkbox" name="staging" ngModel /></tui-check-field>
  <tui-check-field label="production"><input type="checkbox" name="production" ngModel /></tui-check-field>
</tui-check-group>
```

`tui-choice-field` picks one of a few options: a segmented control of radios.
Each option is a direct child `<label>` with a radio bound with `ngModel` (all
with the same `name`, so they share one control) and its text. The radio is
visually hidden and the checked segment is filled. Validation, the error and
the required marker come from that shared control. The option styles sit in
`:where()`, so a utility class on a label overrides them:

```html
<tui-choice-field label="Bump" hint="The part of the version to raise">
  <label><input type="radio" name="bump" value="patch" ngModel required />patch</label>
  <label><input type="radio" name="bump" value="minor" ngModel required />minor</label>
  <label class="has-checked:bg-danger"><input type="radio" name="bump" value="major" ngModel required />major</label>
</tui-choice-field>
```

All fields show the required `*` only when the control's validators report
`required` for an empty value (`required`, but not `[required]="false"`).

`tui-field-input` is a plain styling hook, not a directive. Without `ngModel`
the field still shows the label, hint and focus ring, but it cannot read
validation state, so error messages, the invalid style and the required `*`
marker are not shown.
