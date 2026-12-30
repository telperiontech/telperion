## Theme colours

ng-ui styles itself with Tailwind utilities on your theme, so it takes the app's look without its own stylesheet:

| Colour | Where |
| --- | --- |
| `neutral` | Field borders, hover backgrounds |
| `neutral-600` | The info line (the hint) |
| `secondary` | Focus ring |
| `secondary-700` | The required `*`, the checked choice |
| `danger` | Border and focus ring of an invalid field |
| `danger-600` | Errors: the error text and the text of an invalid field |
| `white` | Text on the checked choice, in an app without `text-auto` |

Define them in `@theme`. The components use the bare name for borders and rings, so a colour with shades (`neutral-50` … `neutral-950`) needs its base value too, e.g. `--color-neutral: var(--color-neutral-500)`.

Text uses a shade: it needs WCAG AA (4.5:1) on the page, and in a dark theme that swaps the palette's ends ([`@telperion/palette`](https://www.npmjs.com/package/@telperion/palette) with `$dark: swap-ends`) no base colour reaches it in both light and dark, while `neutral-600`, `secondary-700` and `danger-600` do. The theme has to define these shades: the palette writes all of them (`$prefix: 'color'`), a theme written by hand adds the three.

The checked choice writes its text with `text-auto`: black or white, whichever reads better on your `secondary-700`. That utility comes from [`@telperion/palette`](https://www.npmjs.com/package/@telperion/palette)'s `tailwind-auto-text()` mixin. An app without the mixin gets `white`, so its `secondary-700` has to be dark enough for white text. To choose the colour yourself, put it on the labels: `class="has-checked:text-black"`.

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

A `<tp-select>` or `<tp-fan>` inside a `tui-field` is labelled, described and focus-tracked like a native control, and `FieldModule` lets it take `ngModel`. The field gives a select its padding and a transparent background; set `--tp-select-control-padding` or `--tp-select-control-background` on the select itself for others.

## Overriding one instance

The styles a field puts on its control and options sit in `:where()`, which has no specificity. A utility class on the element itself wins:

```html
<tui-field label="Amount"><input name="amount" type="number" ngModel class="text-right" /></tui-field>

<tui-choice-field label="Status">
  <label><input type="radio" name="status" ngModel value="open" /> Open</label>
  <label class="has-checked:bg-danger"><input type="radio" name="status" ngModel value="closed" /> Closed</label>
</tui-choice-field>
```
