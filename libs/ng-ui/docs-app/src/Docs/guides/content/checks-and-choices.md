## One checkbox

`tui-check-field` puts the label text next to a checkbox (or a radio) and an info line under it. A required checkbox must be checked:

```html
<tui-check-field label="I accept the terms">
  <input type="checkbox" name="terms" ngModel required />
</tui-check-field>
```

## A list of checked values

`tui-check-group` with `ngModel` is one control whose value is the list of checked values. Mark each checkbox `tngCheckOption` with a `[value]` (`CheckListDirective` of `@telperion/ng-pack/forms` is on the group already). `required` means at least one checked, and `minlength` / `maxlength` count the choices:

```html
<tui-check-group label="Teams" name="teams" ngModel required maxlength="2">
  @for (team of teams; track team) {
    <tui-check-field [label]="team">
      <input type="checkbox" tngCheckOption [value]="team" />
    </tui-check-field>
  }
</tui-check-group>
<!-- the form's value: { teams: ['Design', 'Platform'] } -->
```

The group's hint replaces its checkboxes' hints, so they sit close together.

For named flags instead of a list, put `ngModelGroup` on the group and `ngModel` on each checkbox: `{ notify: { email: true, sms: false } }`.

## One of a few

`tui-choice-field` draws radios as a segmented control. Each option is a direct `<label>` child holding a radio with the same `name`:

```html
<tui-choice-field label="Role">
  <label><input type="radio" name="role" ngModel value="viewer" required /> Viewer</label>
  <label><input type="radio" name="role" ngModel value="editor" /> Editor</label>
  <label><input type="radio" name="role" ngModel value="owner" /> Owner</label>
</tui-choice-field>
```

The radio itself is visually hidden; the checked option is filled with `secondary`. A utility on one label overrides its look, e.g. `class="has-checked:bg-danger"`.

<!-- demo: checks -->
