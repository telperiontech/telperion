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

## Placement and animation

Opening, the strip is placed so that the selected option covers the trigger exactly, then spreads out from it (a `clip-path` transition). When the open strip would pass an edge of the viewport, it slides along (a `translate` transition) until it fits, 8px from the edge; a strip longer than the viewport starts at its start. While it is open it follows the page when it scrolls or resizes.

Closing after a pick, the strip slides the picked option onto the trigger and clips itself down to it. Closing with `Escape`, `Tab` or a press outside slides it back.

The strip lives in the top layer while it is open (a `popover="auto"`), so `overflow: hidden` ancestors do not cut it off. The animation lasts `--tp-fan-duration` (`200ms`), with `--tp-fan-easing` (`ease-out`), and is off with `prefers-reduced-motion: reduce`.

The trigger takes the size of the selected option, measured, so that it animates to the size of a newly selected one (also with `--tp-fan-duration`) while the strip folds onto it. It grows and shrinks from its start corner (the top left in left-to-right text, the top right in right-to-left text), so the picked option lands where the trigger ends up.

The trigger shows a copy of the selected option (a `<tp-selected-content>`), styled like the options in the strip so both have the same size. Style the options through the `--tp-fan-*` variables (or `::part(selected-content-option)` for the copy), so the copy keeps matching them.

## Attributes and properties

| Attribute  | Property   | Default    | Description                                                                         |
| ---------- | ---------- | ---------- | ----------------------------------------------------------------------------------- |
| `value`    | `value`    | first option | The `value` of the selected `<tp-option>`.                                        |
| `axis`     | `axis`     | `inline`   | `inline` or `block`: which way the options run.                                     |
| `name`     | `name`     |            | Form field name.                                                                    |
| `disabled` | `disabled` | `false`    | Non-interactive; left out of the form.                                              |
| `required` | `required` | `false`    | Without any option, `valueMissing`.                                                 |
| `open`     | `open`     | `false`    | Reflects whether the options are spread out (read-only).                            |
| `color`    | `color`    |            | Palette token (`primary`, `secondary`, …) of the selection tint.                    |
| `shade`    | `shade`    | `500`      | `0`–`1000`: lightens or darkens `color`.                                            |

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
| `--tp-fan-selection-color`          | `color` faded to `--tp-fan-selection-percent`                   | Background of the selected option.               |
| `--tp-fan-selection-percent`        | `15%`                                                           | Strength of the selection tint.                  |
| `--tp-fan-selection-contrast-color` | `currentColor`                                                  | Text color of the selected option.               |
| `--tp-fan-duration`                 | `200ms`                                                         | Length of the animation.                         |
| `--tp-fan-easing`                   | `ease-out`                                                      | Timing function of the animation.                |

## Angular

`<tp-fan>` is not yet wired into `@telperion/ng-pack/forms` (`ngModel`) and `@telperion/ng-ui` fields; that comes next.
