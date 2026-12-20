## A labelled control

`tui-field` wraps one control: a `ngModel` input, textarea or select. It draws the label, the border and the focus ring, and an info line under the control that shows the hint, or the first error once the control is invalid and was edited or touched.

```html
<tui-field label="Name" hint="As it appears on invoices">
  <input name="name" ngModel required minlength="3" />
</tui-field>
```

Everything the field shows comes from the control's `NgModel`: no inputs carry the error or the required state. Write the validators once, on the control.

<!-- demo: fields -->

## Error messages

The info line words the first error of the control:

| Validator | Message |
| --- | --- |
| `required` | This field is required |
| `email` | Please enter a valid email address |
| `minlength` / `maxlength` | At least / At most *n* characters |
| `pattern` | Please match the requested format |
| `min` / `max` | Must be at least / at most *n* |

An unknown error reads as its name and value, e.g. `taken: true` for a custom async validator.

## When the error shows

A field shows its error while the control is invalid and was edited, or touched: left after focusing, or marked as touched by `(tngValidSubmit)` on an invalid submit. A fresh form does not greet the user with errors, and a submit shows all of them at once, focusing the first invalid control.

## Controls without `ngModel`

A control outside the form's value, such as a search box that drives a list, opts in to the field's styling with `tui-field-input`:

```html
<tui-field label="Search">
  <input tui-field-input type="search" (input)="searches.next($any($event.target).value)" />
</tui-field>
```

## Sliders and other controls without a box

`<tp-range>` from `@telperion/elements/range` is a field control too, bound with `RangeValueAccessorDirective` from `@telperion/ng-pack/forms`. A slider is not a text box, so give the field `bare`: it draws no border, background or focus ring and no padding, and keeps the label, the hint and the error. The slider shows its own focus.

```html
<tui-field label="Columns" hint="From 1 to 12" bare>
  <tp-range name="columns" min="1" max="12" [ngModel]="columns()"></tp-range>
</tui-field>
```

## Accessibility

- The label names the control through `aria-labelledby`. The `*` is hidden from assistive technology, which hears `required` from the control.
- The info line describes the control through `aria-describedby` while it shows a hint or an error.
- While the error shows, the control has `aria-invalid="true"`, and a new error is announced once from a polite live region.

## Styling the control

The field strips the projected control's border and outline and gives it padding. Those styles sit in `:where()`, which has no specificity, so a utility class on the control wins:

```html
<tui-field label="Code"><input name="code" ngModel class="px-1 font-mono" /></tui-field>
```
