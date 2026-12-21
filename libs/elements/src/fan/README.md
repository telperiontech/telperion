# `<tp-fan>`

A form-associated single select that folds like a hand fan. Closed, it shows only the selected option. Opened, the other options spread out around it while it stays in place. Once one is picked, the strip slides the new one into place and folds up again.

It holds the same [`<tp-option>`](../select/README.md)s as `<tp-select>` and shares its core: selection, form value and validity, `change` events, keyboard and accessible name.

```ts
import "@telperion/elements/fan";
```

```html
<label>
  Size
  <tp-fan name="size" value="m">
    <tp-option value="s">S</tp-option>
    <tp-option value="m">M</tp-option>
    <tp-option value="l">L</tp-option>
  </tp-fan>
</label>
```

## Always one option

A fan always has a selection while it has options:

- Without a `value`, or with one no option has, the first enabled option is selected (the first option when all are disabled).
- When the selected option goes away, the first enabled one takes its place.
- Picking the selected option again only folds the strip: it cannot be deselected.
- A written `value` waits for its option when the options load later. The first option that arrives is selected meanwhile; that is not a change, so no `change` event fires for it.

Without any option, the trigger is empty and disabled, and the field is left out of the form (`required` makes it invalid). Fill the `empty` slot to say why:

```html
<tp-fan name="size" aria-label="Size">
  <span slot="empty">No sizes</span>
</tp-fan>
```

## Axis

`axis` says which way the options run, in the terms of CSS logical properties:

| `axis`             | Options                         | Arrow keys (horizontal text) |
| ------------------ | ------------------------------- | ---------------------------- |
| `inline` (default) | along the line, like words      | `ArrowLeft` / `ArrowRight`   |
| `block`            | stacked, like lines             | `ArrowUp` / `ArrowDown`      |

Both follow the writing mode and direction: in right-to-left text the `inline` options run from right to left and the arrows swap, in vertical text they turn with it. The listbox's `aria-orientation` follows the physical direction.

## Option sizes

Each option is as large as its content by default, so the trigger grows and shrinks with the selection. `--tp-fan-option-size` sets the size of every option along the axis (the strip is a grid, and this is its track size):

| `--tp-fan-option-size` | Options                                                    |
| ---------------------- | ---------------------------------------------------------- |
| `auto` (default)       | each as large as its content                               |
| `1fr`                  | all as large as the largest, so the trigger keeps one size |
| a length (`6em`)       | all that size                                              |

```html
<tp-fan name="plan" value="free" style="--tp-fan-option-size: 1fr">
  <tp-option value="free">Free</tp-option>
  <tp-option value="pro">Professional</tp-option>
  <tp-option value="team">Team</tp-option>
</tp-fan>
```

Across the axis the options always share the size of the largest one (the height of a row, the width of a column).

## Icon-only options

An option can hold just an icon, for example a `<tp-icon>` of a [registered icon set](../icon/README.md#custom-icon-sets). Name it with `aria-label` on the `<tp-option>` rather than with visually hidden text inside it: the copy of the selected option in the trigger lives in the fan's shadow root, where your page's CSS (a `sr-only` class) does not apply, so the hidden text would show there. With `aria-label` the option in the strip is named by it, and the copy in the trigger is an image of that name (`role="img"`), so screen readers read it as the fan's value.

```html
<tp-fan aria-label="Theme" value="auto">
  <tp-option value="auto" aria-label="Auto"><tp-icon family="symbols" slug="contrast"></tp-icon></tp-option>
  <tp-option value="light" aria-label="Light"><tp-icon family="symbols" slug="light_mode"></tp-icon></tp-option>
  <tp-option value="dark" aria-label="Dark"><tp-icon family="symbols" slug="dark_mode"></tp-icon></tp-option>
</tp-fan>
```

`<tp-icon>` brings its own default styles and symbols into the shadow root, so the icon in the trigger is drawn `1em` high like the one in the strip. Classes you put on the icon itself (Tailwind's `text-xl`) do not reach the copy: size it with `font-size` on the fan or with the `--tp-fan-*` variables.

## Placement and animation

Opening, the strip is placed so that the selected option covers the trigger exactly, then spreads out from it (a `clip-path` transition). When the open strip would pass an edge of the viewport, it slides along (a `translate` transition) until it fits, 8px from the edge; a strip longer than the viewport starts at its start. While it is open it follows the page when it scrolls or resizes.

Closing after a pick, the strip slides the picked option onto the trigger and clips itself down to it. Closing with `Escape`, `Tab` or a press outside slides it back.

The strip lives in the top layer while it is open (a `popover="auto"`), so `overflow: hidden` ancestors do not cut it off. The animation lasts `--tp-fan-duration` (`200ms`), with `--tp-fan-easing` (`ease-out`), and is off with `prefers-reduced-motion: reduce`.

The trigger takes the size of the selected option, measured, so that it animates to the size of a newly selected one (also with `--tp-fan-duration`) while the strip folds onto it. The strip folds onto where the resized trigger ends up, also when the layout moves it as it resizes (centred, at the end of a right-to-left line, …).

The trigger shows a copy of the selected option (a `<tp-selected-content>`), styled like the options in the strip so both have the same size. Style the options through the `--tp-fan-*` variables (or `::part(selected-content-option)` for the copy), so the copy keeps matching them.

## Colors

`<tp-fan>` uses the shared palette, like [`<tp-select>`](../select/README.md) and [`<tp-button>`](../button/README.md#theming): `color`, `shade` and `mixer` come from `ShadeMixerLitElement`. They tint the selected option, in the trigger and in the strip, with `color` faded to `--tp-fan-selection-percent` (`15%`) over the background: light gray by default (`contrast`), light blue with `color="primary"`. A tint, not a solid bar, so the option keeps the fan's own text color and also reads on a dark background.

The frame comes from the palette too (`--tp-color-white`, `--tp-color-contrast`, `--tp-color-black`), so re-theming the palette at `:root` or any ancestor re-themes the fan.

```html
<!-- A palette token, at its base shade -->
<tp-fan color="primary" aria-label="Size">…</tp-fan>

<!-- Lightened (shade < 500) and darkened (shade > 500) -->
<tp-fan color="success" shade="200" aria-label="Size">…</tp-fan>
<tp-fan color="danger" shade="800" aria-label="Size">…</tp-fan>

<!-- Solid instead of a tint: the full color, with the contrast color the palette computes for it -->
<tp-fan
  color="primary"
  style="--tp-fan-selection-percent: 100%; --tp-fan-selection-contrast-color: var(--tp-calc-contrast-color)"
  aria-label="Size">…</tp-fan>

<!-- Your own token: one variable, the shades and the contrast color follow -->
<style>
  tp-fan[color="brand"] { --tp-element-color: hsl(265 75% 45%); }
</style>
<tp-fan color="brand" aria-label="Size">…</tp-fan>
```

`--tp-fan-selection-color` sets the selection background directly, past the palette.

## Attributes and properties

| Attribute  | Property   | Default    | Description                                                                         |
| ---------- | ---------- | ---------- | ----------------------------------------------------------------------------------- |
| `value`    | `value`    | first option | The `value` of the selected `<tp-option>`.                                        |
| `axis`     | `axis`     | `inline`   | `inline` or `block`: which way the options run.                                     |
| `name`     | `name`     |            | Form field name.                                                                    |
| `disabled` | `disabled` | `false`    | Non-interactive; left out of the form.                                              |
| `required` | `required` | `false`    | Without any option, `valueMissing`.                                                 |
| `open`     | `open`     | `false`    | Reflects whether the options are spread out (read-only).                            |
| `color`    | `color`    | `contrast` | Palette token of the selection tint: `contrast`, `primary`, `secondary`, `tertiary`, `quaternary`, `success`, `danger`, `warning`, `neutral` or your own (see [Colors](#colors)). |
| `shade`    | `shade`    | `500`      | `0`–`1000`: lightens (below `500`) or darkens (above) `color`.                      |
| `mixer`    | `mixer`    | `none`     | `none`, `black` or `white`, derived from `shade` (read-only).                       |

| Member                                   | Description                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------- |
| `selectedOptions: Signal<WeakRef<…>[]>`  | Read-only signal of the selection (one option, or none without options).    |
| `selectOption(option)`                   | Selects an option.                                                          |
| `showPopover()` / `hidePopover()` / `togglePopover()` | Spread the options out / fold them up; no-op without options. |
| `internals` / `form` / `validity` / …    | Standard form-associated surface from `ElementInternals`.                   |
| `checkValidity()` / `reportValidity()`   | Standard form validity helpers.                                             |

## Events

| Event    | Type                | Description                                                                                       |
| -------- | ------------------- | ------------------------------------------------------------------------------------------------- |
| `change` | `SelectChangeEvent` | The selected option changed. `userInitiated` tells a pick by mouse or keyboard from code.         |
| `toggle` | `ToggleEvent`       | The options spread out or folded up. Does not bubble.                                             |
| `tp-value-settle` | `Event`   | The value has settled, the fan's own fallback included (see [Events for form bindings](#events-for-form-bindings)). Does not bubble. |

## Keyboard

Focus stays on the trigger (`role="combobox"`); the strip is a `role="listbox"`.

| Key                                  | Closed                         | Open                                   |
| ------------------------------------ | ------------------------------ | -------------------------------------- |
| Arrow along the axis                 | Open on the selected option    | Move to the next / previous option     |
| `Alt` + arrow toward the start       | Open                           | Pick the active option and close       |
| `Home` / `End`                       | Open on the first / last option | Move to the first / last option       |
| `Enter` / `Space`                    | Open                           | Pick the active option and close       |
| `Escape`                             |                                | Close                                  |
| `Tab`                                |                                | Close and move on                      |
| Characters                           | Open on the matching option    | Move to the matching option (type-ahead) |

## Slots and parts

| Slot      | Description                               |
| --------- | ----------------------------------------- |
| (default) | The `<tp-option>`s.                       |
| `empty`   | Shown in the trigger while there is no option. |

| Part                      | Description                                        |
| ------------------------- | -------------------------------------------------- |
| `trigger`                 | The combobox, the size of the selected option.     |
| `strip`                   | The listbox popover holding the options.           |
| `selected-content-option` | The copy of the selected option in the trigger.    |

## CSS custom properties

All default styles sit in `@layer base` and read these variables with their default as the fallback, so they can be set on the fan or any ancestor.

| Variable                            | Default                                                         | Description                                      |
| ----------------------------------- | --------------------------------------------------------------- | ------------------------------------------------ |
| `--tp-fan-background`               | `var(--tp-color-white)`                                         | Background of the trigger and the strip.         |
| `--tp-fan-border-width`             | `1px`                                                           | Border width of the trigger and the strip.       |
| `--tp-fan-border-color`             | `color-mix(in oklab, var(--tp-color-contrast) 20%, transparent)` | Border color.                                   |
| `--tp-fan-radius`                   | `0.375em`                                                       | Corner radius.                                   |
| `--tp-fan-shadow`                   | `0 0.25em 0.75em color-mix(…)`                                  | Shadow of the open strip.                        |
| `--tp-fan-option-padding`           | `0.25em 0.75em`                                                 | Padding of each option.                          |
| `--tp-fan-option-size`              | `auto`                                                          | Size of each option along the axis: `auto`, `1fr` (all as the largest) or a length; see [Option sizes](#option-sizes). |
| `--tp-fan-selection-color`          | `color` faded to `--tp-fan-selection-percent`                   | Background of the selected option.               |
| `--tp-fan-selection-percent`        | `15%`                                                           | Strength of the selection tint.                  |
| `--tp-fan-selection-contrast-color` | `currentColor`                                                  | Text color of the selected option.               |
| `--tp-fan-duration`                 | `200ms`                                                         | Length of the animation.                         |
| `--tp-fan-easing`                   | `ease-out`                                                      | Timing function of the animation.                |

## Angular

`SelectValueAccessorDirective` from `@telperion/ng-pack/forms` binds it with `ngModel`, `formControl` or `formControlName`, as it does `<tp-select>`, and `<tui-field>` from `@telperion/ng-ui/form/field` labels, describes and focus-tracks it. For a `null` model or a value no option has, the model takes the option the fan falls back to, without marking the control dirty (see the [forms README](../../../ng-pack/forms/README.md#tp-fan)).

## Events for form bindings

`tp-value-settle` (not bubbling) tells that the value has settled: once a write to `value` has been applied to the options there are, and after every other change, the first sync and the fallback to the first option included. A form binding reads `value` on it to keep its model in step with what the fan shows; `change` stays for edits. It does not fire while there is no option yet for a written value.
