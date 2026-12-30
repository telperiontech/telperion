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

`<tp-select>` from `@telperion/elements/select` is a field control too. `FieldModule`
brings the directive that binds it with `ngModel` (`SelectValueAccessorDirective` of
`@telperion/ng-pack/forms`) and the one for options with a value of any type
(`<tp-option [ngValue]>`), so there is nothing else to import; the field reads its validation like any control and draws its focus ring
while the select's combobox has focus. Like every field control, it is named by the field's label
(see [Labelling](#labelling)):

```html
<tui-field label="Camera">
  <tp-select name="camera" [ngModel]="selected" (ngModelChange)="pick($event)" required>
    @for (camera of cameras(); track camera.deviceId) {
      <tp-option [value]="camera.deviceId">{{ camera.label }}</tp-option>
    }
  </tp-select>
</tui-field>
```

The select fills the field: the field gives it its own padding and a transparent background, through
`--tp-select-control-padding` and `--tp-select-control-background` (it also sets the `--tp-select-button-*` names
of `@telperion/elements` before 11). So a click anywhere in the box opens it. Set the variables on the select for
others; a value on an ancestor such as `:root` does not reach a select in a field. A select with a control of its
own (`slot="control"`) is padded like any other control, and with `bare` the field sets nothing.

`<tp-fan>` from `@telperion/elements/fan` works the same way. It always has a selection, so its model takes the
option it falls back to:

```html
<tui-field label="Plan">
  <tp-fan name="plan" ngModel>
    <tp-option value="free">Free</tp-option>
    <tp-option value="pro">Professional</tp-option>
  </tp-fan>
</tui-field>
```

`<tp-range>` from `@telperion/elements/range` (9.14+) is a field control as well, bound
with `ngModel` through `FieldModule` alone (`RangeValueAccessorDirective` of `@telperion/ng-pack/forms`). The slider is the element itself (`role="slider"`), so it takes the
field's `aria-labelledby`, `aria-describedby` and `aria-invalid` on its host, and the field knows
while it has focus. A slider is not a text box: give the field `bare` to drop the box.

### `bare`: a field without a box

`<tui-field bare>` draws no border, background or focus ring around its control and gives it no
padding. The label, the hint, the error and the invalid state stay, so the control has to show its
own focus, as `<tp-range>` does on its thumb.

```html
<tui-field label="Columns" hint="From 1 to 12" bare>
  <tp-range name="columns" min="1" max="12" [ngModel]="columns()"></tp-range>
</tui-field>
```

`bare` is a boolean attribute (`bare`, `[bare]="compact()"`). The box rules give way through the
wrapper's `bare` class (`[field-input].bare`), so nothing has to be overridden in the app.

`bare` relies on Tailwind, utilities and preflight both: its rules are utilities
(`[&.bare]:border-none`, …), and it leaves the projected control's own look to preflight, which makes
form controls transparent and takes their margins and native font away. Without preflight a bare field
shows the browser's own input background and spacing. See the package README for the Tailwind setup.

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
label, with an optional hint under the group. The group's hint replaces the
hints of its checkboxes: their info line is hidden unless one shows an error, so
they sit close together.

With `ngModel` (and a `name`) the group is **one control** whose value is the
list of the checked values. Its checkboxes carry `tngCheckOption` and a
`[value]`, and no `ngModel` (`CheckListDirective` of `@telperion/ng-pack/forms`).
Validation, the error under the group and the required `*` in the legend come
from that control, like `tui-field`: `required` means at least one checked
("Choose at least one"), `minlength` / `maxlength` count the checked values. On
an invalid submit the group's first checkbox is focused.

```html
<tui-check-group label="Collections" hint="Where the board shows up" name="collectionIds"
                 [ngModel]="board.collectionIds" required>
  @for (collection of collections; track collection.id) {
    <tui-check-field [label]="collection.name">
      <input type="checkbox" tngCheckOption [value]="collection.id" />
    </tui-check-field>
  }
</tui-check-group>
<!-- NgForm.value → { collectionIds: ['c1', 'c3'] }, in the order of the checkboxes -->
```

Values written from the model that have no checkbox (yet) are kept after the
checked ones, so saving does not drop them.

Without `ngModel` the group holds no control: put `ngModelGroup` on it to
collect checkboxes with their own `ngModel` under one key:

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

### `compact`: no space for an empty info line

A field keeps the height of one line under its control, so the page does not move when its error
comes. `<tui-field compact>` gives that line no height while it is empty, for a field in a list row
or a toolbar. A hint or an error still shows, and the field grows by it.

Without a `label` the field draws no legend and no `*`. Give the control a name of its own then:

```html
<!-- In a table row under a "Role" column -->
<tui-field compact>
  <select name="role" [attr.aria-label]="'Role of ' + member.name" [ngModel]="member.role">…</select>
</tui-field>
```

`compact` is a boolean attribute and goes with `bare`.

## Error messages

The info line shows the hint, or the first error of the control. With both, it still takes one line:
the error is open, and the hint is a button next to it that swaps them
([`<tp-details-set>`](https://github.com/telperiontech/telperion/tree/main/libs/elements/src/details-set)
of `@telperion/elements`). A new error opens the error again; once it is fixed, the hint is plain text.
A text longer than the line wraps. `required`, `email`, `minlength`, `maxlength`,
`pattern`, `min` and `max` have English texts; other errors show their name and value until you word
them. `provideFieldMessages` sets the texts for the app, a route or a component:

```ts
import { provideFieldMessages } from '@telperion/ng-ui/form/field';

provideFieldMessages({
  required: 'Bu alan zorunlu',
  email: 'Geçerli bir e-posta girin',
  minlength: 'En az {requiredLength} karakter',
  taken: ({ value }) => `${value} kullanılıyor`,
  choices: { required: 'En az birini seçin', minlength: 'En az {requiredLength} seçim' },
  labels: { error: 'Hata', hint: 'İpucu' },
})
```

- A message is a text, with the error's values in braces, or a function of the error's value.
- `labels: { error, hint }` names the two buttons of a line with an error and a hint, for assistive
  technology (in English "Error" and "Hint").
- `choices` words the errors of a `tui-check-group` with `ngModel`, whose length errors count choices
  instead of characters. An error missing there takes the text outside `choices` of the same source.

In a template, `[tuiFieldMessages]` does the same for the fields inside an element, and `[messages]`
for one field:

```html
<form [tuiFieldMessages]="{ required: 'Needed for the invoice' }">
  <tui-field label="Key" [messages]="{ pattern: 'Lower case letters, digits and dashes' }">
    <input name="key" ngModel required pattern="[a-z0-9-]+" />
  </tui-field>
</form>
```

Each text is looked up from the inside out: the field, the elements around it, the component, the
route, the app, the English defaults. So each place gives only the texts that differ there.

### Languages and loaded messages

Everywhere messages are given, a `Signal`, `Promise` or `Observable` of them works too, and
`provideFieldMessages` takes a function that may `inject()`:

```ts
@Injectable({ providedIn: 'root' })
export class Translations {
  readonly #http = inject(HttpClient);
  readonly language = signal('tr');
  readonly fieldMessages = toObservable(this.language).pipe(
    switchMap(language => this.#http.get<FieldMessages>(`/i18n/${language}/fields.json`)),
  );
}

// app.config.ts
provideFieldMessages(() => inject(Translations).fieldMessages)
```

- Errors on the page follow a new language. The old texts stay until the new ones are there.
- Until the first messages arrive, a field shows the texts of the next place around it, in the end
  the English ones. The source is read once the first field needs it.
- When the source fails, the texts stay as they are and Angular's `ErrorHandler` gets the error.
- Braces fill in values only. For plural forms, use a function or the app's i18n library.

### Errors only the server knows

A value the server refused is a validation error like any other with `[tngRejectValue]` of
`@telperion/ng-pack/forms`, which `FieldModule` exports:

```html
<tui-field label="Key" [messages]="{ taken: '{value} is taken' }">
  <input name="key" ngModel required [tngRejectValue]="takenKeys()" tngRejectValueAs="taken" />
</tui-field>
```

`(tngValidSubmit)` marks every control as touched, so the error also shows in a field nobody edited.

`tui-field-input` is a plain styling hook, not a directive. Without `ngModel`
the field still shows the label, hint and focus ring, but it cannot read
validation state, so error messages, the invalid style and the required `*`
marker are not shown.

## Labelling

`tui-field`'s `label` is drawn as a `<legend>`, which on its own names only the
group. `FieldModule` therefore gives the projected control (`<input>`,
`<textarea>`, `<select>`, `<tp-select>`, `<tp-fan>` or `<tp-range>`) an `aria-labelledby` pointing at the
legend, so screen readers and axe-core read the field's label as the control's
name. The required `*` is `aria-hidden`; the control's own `required` says it.

- A control with its own static `aria-label` or `aria-labelledby` keeps that
  name. A bound `[attr.aria-label]` names the control in a field without a
  `label`; next to a `label` it is not seen, and the label wins.
- `tui-check-field` wraps its control in a `<label>`, and `tui-check-group` /
  `tui-choice-field` name their fieldset: their controls get no
  `aria-labelledby`.
- The labelling comes from `FieldLabelledControlDirective`, which `FieldModule`
  exports; it does nothing outside a `tui-field`.

## Hints, errors and screen readers

Each field's info line (`tui-field-info`, under the field) has an id
(`tui-field-info-N`, the field's `describedById`). `FieldModule` also exports
`FieldDescribedControlDirective`, which sits on the same controls as the
labelling directive and links them to that line:

- **`aria-describedby`**: while the info line shows the hint or an error, the
  control points at it, so a screen reader reads it after the control's name on
  focus. A field without a hint and without a shown error describes nothing (no
  reference to an empty element). A static `aria-describedby` on the control is
  kept, with the field's id added after it:
  `<input aria-describedby="terms" …>` → `aria-describedby="terms tui-field-info-3"`.
- **`aria-invalid="true"`** while the field shows its error (the same condition
  as the red style: invalid, and edited or touched). Otherwise the control has
  no `aria-invalid` at all. A static `aria-invalid` on the control is kept.
- **Announcing errors**: inside the info line the error text sits in a polite
  live region (`aria-live="polite"`) that is always there and holds nothing but
  the error. A new or changed error (e.g. "At least 3 characters are required"
  while typing) is announced once, after what the user is typing; a cleared
  error and the hint are not announced. The hint and a standing error reach the
  user through `aria-describedby` on focus, which is not re-read on change, so
  the text is not read twice. On an invalid submit `tngValidSubmit` focuses the
  first invalid control before the errors are drawn: it is read with its old
  description, then its error is announced once. Errors of the other fields are
  queued as polite announcements as well.

  Why not `role="alert"` or `aria-live` only while an error shows: a live region
  must already be in the accessibility tree when its text changes, so a role or
  attribute added together with the error is announced unreliably, and
  `role="alert"` is assertive: it would cut into typing on every keystroke that
  changes the error.

In groups the description belongs to the group:

- `tui-check-group` and `tui-choice-field` put `aria-describedby` on their
  `<fieldset>`, which screen readers read on entering the group. Their
  checkboxes and radios are not described by the group, and nothing gets
  `aria-invalid`: ARIA has no invalid state for a group or a radio, so the error
  text in the description says it.
- A `tui-check-field` describes its own checkbox (or radio) by its hint or
  error and marks it `aria-invalid`. In a `tui-check-group` its hint is hidden,
  so only its shown error describes it there.
- `<tp-select>` forwards `aria-describedby` and, from `@telperion/elements`
  9.8.0, `aria-invalid` to its combobox, so a screen reader
  announces it as invalid and reads the error. With an older
  `@telperion/elements` only the description reaches it. `<tp-fan>` forwards
  both, as it does.

## Theming

The fields do not assume a colour scheme: they use no `dark:` variants and do
not follow `prefers-color-scheme`. Light or dark is the app's decision. The
surface colour comes from a CSS variable; the border, label, hint and error
colours come from the app's Tailwind theme and the inherited text colour.

| Colour | Used for |
| --- | --- |
| `neutral` | the border |
| `secondary` | the focus ring |
| `danger` | the border and focus ring of an invalid field |
| `neutral-600` | the hint |
| `secondary-700` | the required `*` and the checked choice of `tui-choice-field` |
| `danger-600` | the error text and the text of an invalid field |

Text uses the shades because it needs WCAG AA (4.5:1) on the page: on a
palette whose dark theme swaps its ends (`@telperion/palette`'s
`$dark: swap-ends`), no base colour reaches it in light and in dark, and these
shades do. The theme has to define them: `@telperion/palette` writes every
shade (`$prefix: 'color'`); a theme written by hand adds these three.

The checked choice's text is `text-auto`, the utility of `@telperion/palette`'s
`tailwind-auto-text()` mixin: black or white, whichever reads better on the
app's `secondary-700`. An app without the mixin gets `white` there.

| Variable | Default | Used by |
| --- | --- | --- |
| `--tui-field-background` | `Canvas` | the control box of `tui-field`, the segments of `tui-choice-field` |

The default is the `Canvas` system colour: the page colour of the used
[`color-scheme`](https://developer.mozilla.org/docs/Web/CSS/color-scheme). A
page without a `color-scheme` is light, so its fields are white; a page (or a
part of it) with `color-scheme: dark` gets dark fields without setting the
variable, next to the `CanvasText` text the browser gives it.

```css
/* Follow the OS setting: fields, inputs and scrollbars all switch */
:root {
  color-scheme: light dark;
}

/* A class-based dark theme */
.dark {
  color-scheme: dark;
}

/* Fields of the theme's own colour, e.g. on a tinted card */
.card-muted {
  --tui-field-background: var(--color-neutral-50);
}

/* One field only */
tui-field.compact {
  --tui-field-background: transparent;
}
```

Up to 1.11 the default was `var(--tp-color-white, white)`; an app that set
`--tp-color-white` to colour its fields sets `--tui-field-background` instead.

Set the text colour for the dark theme as well (e.g. on `body`): the field
inherits it, and Tailwind's preflight makes the projected input transparent, so
the field's background shows through it.
