## Theme colours

ng-ui styles itself with Tailwind utilities on your theme, so it takes the app's look without its own stylesheet:

| Colour | Where |
| --- | --- |
| `neutral` | Field borders, the info line, hover backgrounds |
| `secondary` | Focus ring, the required `*`, the checked choice |
| `danger` | Errors: border, text and focus ring of an invalid field |
| `white` | Text on the checked choice |

Define them in `@theme`. A colour with shades (`neutral-50` … `neutral-950`) needs its base value too, e.g. `--color-neutral: var(--color-neutral-500)`, because the components use the bare name.

## The field background

Fields fill with `--tui-field-background`, falling back to `Canvas`, the page colour of the used `color-scheme`: white on a light page, dark under `color-scheme: dark` (or `light dark` on a dark OS). Set the variable for fields of your theme's own colour, or for fields on a tinted card:

```css
:root {
  color-scheme: light dark;
}

.dark-theme {
  --tui-field-background: var(--color-neutral-900);
}

.card-muted {
  --tui-field-background: var(--color-neutral-50);
}
```

## With `@telperion/elements`

`<tp-button>`, `<tp-select>` and `<tp-fan>` read the shade-mixer palette (`--tp-color-*`). Point it at your theme once, and buttons, selects and fields match:

```css
:root {
  --tp-color-white: var(--color-white);
  --tp-color-black: var(--color-black);
  --tp-color-primary: var(--color-primary);
  --tp-color-secondary: var(--color-secondary);
  --tp-color-danger: var(--color-danger);
  --tp-color-neutral: var(--color-neutral);
}
```

A `<tp-select>` or `<tp-fan>` inside a `tui-field` is labelled, described and focus-tracked like a native control; bind it with `SelectValueAccessorDirective` of `@telperion/ng-pack/forms`.

## Overriding one instance

The styles a field puts on its control and options sit in `:where()`, which has no specificity. A utility class on the element itself wins:

```html
<tui-field label="Amount"><input name="amount" type="number" ngModel class="text-right" /></tui-field>

<tui-choice-field label="Status">
  <label><input type="radio" name="status" ngModel value="open" /> Open</label>
  <label class="has-checked:bg-danger"><input type="radio" name="status" ngModel value="closed" /> Closed</label>
</tui-choice-field>
```
