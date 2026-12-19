# `<tp-range>`

A form-associated slider for a number between `min` and `max`: like `<input type="range">`, with
parts to style.

```html
<label>Volume <tp-range name="volume" value="40"></tp-range></label>
```

## Setup

```ts
import "@telperion/elements/range";
```

It is also part of the root `@telperion/elements` import and of the all-in-one IIFE. Standalone
script:

```html
<script src="https://unpkg.com/@telperion/elements/iife/range/index.js"></script>
```

## Attributes / properties

| Attribute  | Property   | Type                          | Default | Description |
| ---------- | ---------- | ----------------------------- | ------- | ----------- |
| `value`    | `value`    | `number`                      | middle  | The value; the attribute is also what `form.reset()` goes back to. |
| `min`      | `min`      | `number`                      | `0`     | The lowest value. |
| `max`      | `max`      | `number`                      | `100`   | The highest value (never below `min`). |
| `step`     | `step`     | `number`                      | `1`     | The step values snap to, counted from `min`. |
| `name`     | `name`     | `string`                      |         | The name the value is submitted under. |
| `disabled` | `disabled` | `boolean`                     | `false` | Disables the slider. |
|            | `format`   | `(value: number) => string`   |         | The text screen readers say for a value (`aria-valuetext`), e.g. ``value => `${value}%` ``. |

The value is clamped to `min`–`max` and snapped to `step`, rounded to the decimals of `min` and
`step`, so `0.1 + 0.2` is `0.3`. Like a native range it always has a value (the middle when none was
set), so it has no `required`. Changing `min`, `max` or `step` moves the value into the new bounds.

Methods: `stepUp(count?)` and `stepDown(count?)` move the value by steps without firing events.
`form`, `labels`, `validity`, `willValidate`, `checkValidity()` and `reportValidity()` work as on a
native control.

## Interaction

| Input | Moves the value |
| ----- | --------------- |
| Press on the track, drag | To the point under the pointer |
| Arrow Right / Up, Arrow Left / Down | One step up / down (Left and Right swap in right-to-left) |
| Page Up / Page Down | A tenth of the range up / down, at least one step |
| Home / End | To `min` / `max` |

## Events

| Event    | When |
| -------- | ---- |
| `input`  | While the value changes, by pointer or keyboard. Bubbles and crosses shadow roots. |
| `change` | When the user is done: on release (if the value changed), or with each key press. Bubbles. |

Setting `value` from code fires neither, as on native controls.

## Accessibility

The element is the slider itself: `role="slider"`, `aria-valuenow`, `aria-valuemin`,
`aria-valuemax`, `aria-valuetext` (from `format`) and `aria-disabled` go through `ElementInternals`.
Name it with a `<label>`, `aria-label` or `aria-labelledby`. It is reachable by Tab (`tabindex="0"`
unless the page gives another) and taken out of the tab order while disabled.

## Forms

It takes part in forms like a native control: `name` and `value` are submitted, `form.reset()`
restores the `value` attribute, a disabled `<fieldset>` disables it, and the browser restores it on
back and forward navigation. In Angular, `@telperion/ng-pack/forms` binds it to `ngModel` and
reactive forms.

## Styling

| Part       | What |
| ---------- | ---- |
| `track`    | The whole track; it carries `--tp-range-fill`, so every part can use it. |
| `progress` | The track from `min` up to the value. |
| `thumb`    | The handle at the value; outlined on `:focus-visible`. |

| Custom property         | Default                       | Description |
| ----------------------- | ----------------------------- | ----------- |
| `--tp-range-fill`       | (read-only)                   | How far the value is along the track, as a percentage. |
| `--tp-range-color`      | `--tp-color-primary`, a blue  | Color of the progress and the thumb. |
| `--tp-range-track-color`| `currentColor` at 20%         | Color of the track. |
| `--tp-range-track-size` | `0.25em`                      | Thickness of the track. |
| `--tp-range-thumb-size` | `1em`                         | Size of the thumb, and the element's height. |

```css
tp-range.fancy::part(track) {
  background: linear-gradient(to right, #f59e0b var(--tp-range-fill), #e5e7eb var(--tp-range-fill));
}
tp-range.fancy::part(progress) { background: none; }
```

The element is `inline-block`, `10em` wide by default; give it an `inline-size` like any element.
