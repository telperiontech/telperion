# `<tp-announcer>`

A polite live region (`role="status"`) that says each announcement to screen readers: "Saved",
"3 results", "Moved to column 2". Every announcement renders as a new node, so screen readers read
it out also when the text is the same as before.

```html
<tp-announcer id="status"></tp-announcer>
```

```ts
document.querySelector("#status").announce("Saved");
```

## Setup

```ts
import "@telperion/elements/announcer";
```

It is also part of the root `@telperion/elements` import and of the all-in-one IIFE. Standalone
script:

```html
<script src="https://unpkg.com/@telperion/elements/iife/announcer/index.js"></script>
```

Keep the element in the page from the start: screen readers watch live regions that exist before
their content changes, and may miss one added together with its first announcement.

## Attributes / properties

| Attribute | Property  | Type      | Default | Description |
| --------- | --------- | --------- | ------- | ----------- |
| `message` | `message` | `string`  | `""`    | The latest announcement; every new value is said. |
| `visible` | `visible` | `boolean` | `false` | Shows the text on screen too; otherwise it is visually hidden. |

Method: `announce(text)` says `text`, also when it is the text said last (setting `message` to the
same value again does not).

The host gets `role="status"`, `aria-live="polite"` and `aria-atomic="true"` unless it already has
them: `<tp-announcer aria-live="assertive">` interrupts instead of waiting.

## Frameworks

```html
<!-- Angular: a new value of status() is said -->
<tp-announcer [message]="status()"></tp-announcer>
```

## Styling

With `visible`, the host is a block that shows the text; `::part(message)` reaches the text node's
wrapper.
