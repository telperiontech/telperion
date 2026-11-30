# `<tp-copy>`

A button that copies a text to the clipboard. After a successful copy its icon turns into a check
and the `copied` attribute is set for a moment.

```html
<tp-copy value="pnpm add @telperion/elements"></tp-copy>
<tp-copy value="bcn_..." label="Copy the token">Copy</tp-copy>
```

## Setup

```ts
import "@telperion/elements/copy";
```

It is also part of the root `@telperion/elements` import and of the all-in-one IIFE. Standalone
script:

```html
<script src="https://unpkg.com/@telperion/elements/iife/copy/index.js"></script>
```

`<tp-code copyable>` uses it for its copy button.

## Attributes / properties

| Attribute      | Property      | Type      | Default    | Description |
| -------------- | ------------- | --------- | ---------- | ----------- |
| `value`        | `value`       | `string`  | `""`       | The text to copy. |
| `label`        | `label`       | `string`  | `"Copy"`   | Accessible name and tooltip before copying. |
| `copied-label` | `copiedLabel` | `string`  | `"Copied"` | Accessible name and tooltip after a successful copy. |
| `duration`     | `duration`    | `number`  | `2000`     | How long the copied state lasts, in ms. |
| `disabled`     | `disabled`    | `boolean` | `false`    | Disables the button. |
| `copied`       | `copied`      | `boolean` | `false`    | Read-only, reflected. Set for `duration` ms after a successful copy. |

Method: `copy()` copies `value` and resolves to whether it worked.

Copying uses the async Clipboard API, and `document.execCommand("copy")` where that is not
available (insecure contexts). `copyText(text)` is exported for the same copy without the element.

## Events

| Event     | `detail`                              | When |
| --------- | ------------------------------------- | ---- |
| `tp-copy` | `{ value: string; success: boolean }` | After each copy attempt (click or `copy()`). Bubbles and crosses shadow roots. |

## Slot

The default slot is an optional visible label, shown after the icon. Without it the button is the
icon alone, named by `label`.

## Styling

The inner button has no look of its own: it fills the host and inherits font and color. Style the
host like any element (classes, utility CSS), and the success state with `tp-copy[copied]`.

```css
tp-copy.pill { padding: 0.4em 0.9em; border: 1px solid #c8ccd4; border-radius: 999px; }
tp-copy.pill[copied] { border-color: #2e9d5b; }
```

| Custom property           | Default                                 |
| ------------------------- | --------------------------------------- |
| `--tp-copy-success-color` | `--tp-color-success`, then `green`      |
| `--tp-copy-icon-size`     | `1.15em`                                |
| `--tp-copy-gap`           | `0.4em` (between the icon and the label) |

Parts: `button`, `icon`.
