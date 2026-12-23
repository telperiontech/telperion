# `<tp-popover>`

Framework-agnostic popover element built on the native [Popover API](https://developer.mozilla.org/docs/Web/API/Popover_API) and [CSS Anchor Positioning](https://developer.mozilla.org/docs/Web/CSS/CSS_anchor_positioning). Placement is **pure CSS** — JavaScript only parses attributes, resolves the anchor target, and (optionally) wires triggers.

## Highlights

- Auto-applies the native `popover` attribute (`auto` by default; switch with `mode="manual"`).
- Resolves anchor from a `target` querySelector string, falling back to `parentElement`.
- Declarative `position` syntax with shorthands (`center / top`, `start`, `top to bottom`, …).
- Optional `trigger` support (`click` / `hover`).
- An `open` property (reflected) to show and hide it declaratively; it follows triggers and light dismiss.
- `focus-on-open` moves the focus into the popover when it opens, also in cross-origin subframes, where the native `autofocus` is blocked.
- Use plain CSS `margin` on the popover to add a gap from its anchor.
- Automatic edge-flipping via the default `position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline`.

## Attributes

| Attribute       | Type / values                                     | Default                            | Description                                                                |
| --------------- | ------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------- |
| `mode`          | `auto` \| `manual`                                | `auto`                             | Mirrored to the native `popover` attribute.                                |
| `target`        | querySelector string                              | _(parent element)_                 | Anchor element. Falls back to `parentElement` if missing/unresolved.       |
| `position`      | `<p-inl> to <t-inl> / <p-blk> to <t-blk>`         | `center to center / bottom to top` | Placement spec. See grammar below.                                         |
| `trigger`       | `manual` \| `click` \| `hover`                    | `click`                            | How the resolved target opens the popover. See [Triggers](#triggers).      |
| `focus-on-open` | boolean                                           | `false`                            | On open, focus the first `[autofocus]` element inside, else the first focusable one. See [Focus on open](#focus-on-open). |
| `open`          | boolean                                           | `false`                            | Whether it is shown. Setting it shows or hides it; triggers, light dismiss and `showPopover()`/`hidePopover()` set it back. |

### Position grammar

Three forms are accepted:

```
<pop-inline> to <target-inline> / <pop-block> to <target-block>   # full
<inline> / <block>                                                # two-keyword
<single-axis-or-keyword>                                          # single (no `/`)
```

- Inline keywords: `start` · `center` · `end`
- Block keywords: `top` · `middle` · `bottom`

The full form names the popover edge → target edge on each axis. For example, `position="center to center / bottom to top"` puts the popover **above** its target and **horizontally centered** to it.

**Two-keyword shorthand** picks the natural "outside" mapping per axis:

| Inline   | Expands to        |     | Block    | Expands to          |
| -------- | ----------------- | --- | -------- | ------------------- |
| `start`  | `end to start`    |     | `top`    | `bottom to top`     |
| `center` | `center to center`|     | `middle` | `middle to middle`  |
| `end`    | `start to end`    |     | `bottom` | `top to bottom`     |

So `center / top` ≡ `center to center / bottom to top`, and `end / bottom` ≡ `start to end / top to bottom`. Each half may also be the full `a to b` form.

**Single axis** (no `/`) — pass just one half (`<a> to <b>` or a single keyword) and the other axis defaults to its centered/middle form. E.g. `top to bottom` ≡ `center to center / top to bottom`, `start to center` ≡ `start to center / middle to middle`.

**Single keyword** picks the same mapping for one axis and centers/middles the other:

| Value    | Expands to                       |
| -------- | -------------------------------- |
| `start`  | `end to start / middle to middle`|
| `center` | `center to center / middle to middle` |
| `end`    | `start to end / middle to middle`|
| `top`    | `center to center / bottom to top`|
| `middle` | `center to center / middle to middle` |
| `bottom` | `center to center / top to bottom`|

### Gap between popover and anchor

Use plain CSS `margin` on the popover element. Because the popover is absolutely positioned via anchor positioning, the margin shifts it away from the anchor edge it is pinned to:

```css
tp-popover {
  margin: 0.5rem;
}
```

### Matching the anchor's width

The popover exposes its anchor's width as `--tp-popover-anchor-width` (`anchor-size(width)`, or the measured width where the fallback places it), e.g. for a dropdown at least as wide as its trigger:

```css
tp-popover.menu {
  min-inline-size: var(--tp-popover-anchor-width);
}
```

### Open state

`open` is the popover's state as a property and an attribute. Set it to show or hide the popover; when a
trigger, a light dismiss or a call to `showPopover()`/`hidePopover()` opens or closes it, `open` follows on the
`toggle` event. So a framework binds it like any other input:

```html
<!-- A tooltip driven by the app's state, never closing other popovers -->
<tp-popover target="#point" mode="manual" trigger="manual" ?open=${active}>…</tp-popover>
```

### Focus on open

A popover used as a small dialog (a form, `role="dialog"`) should take the focus when it opens.
The native popover focuses an `[autofocus]` element inside it, but browsers block `autofocus` in a
cross-origin subframe (Chromium logs "Blocked autofocusing on a … element in a cross-origin
subframe"), so in a sandboxed or embedded frame the field never gets the focus.

With `focus-on-open` the element does it on the `toggle` event to open, where nothing blocks it:

1. the first `[autofocus]` element inside, else
2. the first focusable element (links with `href`, buttons, fields, `[tabindex]`, …), skipping
   disabled, hidden, inert and `tabindex="-1"` ones.

When the focus is already inside (the native `autofocus` worked) or nothing can take it, it is left
where it is. Hiding the popover returns the focus to where it was before, as natively.

```html
<button id="rename">Rename</button>
<tp-popover target="#rename" role="dialog" aria-label="Rename" focus-on-open>
  <form>
    <input name="name" autofocus />
    <button>Save</button>
  </form>
</tp-popover>
```

With `trigger="hover"` the popover also opens on focus of its anchor, so `focus-on-open` moves the
focus away from the anchor as soon as it is reached; use it with `click` or `manual`.

## Triggers

- `click`: a click on the anchor opens the popover, the next one closes it.
- `hover`: the popover is open while the anchor or the popover is hovered or focused. A finger cannot hover, so on touch screens a tap on the anchor opens it, and another tap on the anchor or one elsewhere closes it, also with `mode="manual"`. An anchor that does something of its own when it is clicked does that on the tap too.
- `manual`: the anchor does nothing; open it with `open`, `showPopover()` or a `popovertarget` button.

## Examples

```html
<!-- Anchor to parent. -->
<div>
  Anchor
  <tp-popover position="center to center / bottom to top">Above the parent.</tp-popover>
</div>

<!-- Anchor to an element by selector + click trigger. -->
<button id="trigger">Click me</button>
<tp-popover
  target="#trigger"
  position="start to start / top to bottom"
  trigger="click"
>
  Popover content.
</tp-popover>

<!-- Automatic edge-flipping is on by default. Disable it with: -->
<style>
  tp-popover.no-flip { position-try-fallbacks: none; }
</style>
<tp-popover class="no-flip" position="center to center / bottom to top">
  Stays put even when clipped.
</tp-popover>
```

## Browser support

Requires the native Popover API (Safari / iOS 17, Chrome 114, Firefox 125).

- **With CSS Anchor Positioning** (Safari 26, Chrome 125, Firefox 147): placement is pure CSS. The anchor sides come from attribute selectors, not typed `attr()`, so every engine with anchor positioning places the popover.
- **Without it** (Safari 17–18, Firefox before 147): the `anchor()` rules are dropped and a small fallback takes over. While the popover is open it follows the anchor with [`anchorPosition`](../../../dom-utils/README.md#anchorposition) from `@telperion/dom-utils` (on resize, scroll and window resize) and writes `--tp-popover-fallback-x` / `-y`, which a `@supports not (anchor-name: …)` rule uses as `left` / `top`, and `--tp-popover-fallback-anchor-width`, which stands in for `anchor-size(width)` in `--tp-popover-anchor-width`. It reads the same `position` and keeps `margin`, and it always flips like the default `position-try-fallbacks` (a `position-try-fallbacks` override has no effect there).
