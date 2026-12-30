# `<tp-menu>`

A list of choices that opens from a button, from a right click, or from both. It brings the behaviour of a menu (keyboard, focus, submenus, placement, what screen readers are told) and no look: styling it is up to the app.

```html
<button id="more">More</button>

<tp-menu target="#more">
  <a href="/settings">Settings</a>
  <button>Rename…</button>
  <hr />
  <button disabled>Archive</button>
</tp-menu>
```

```ts
import "@telperion/elements/menu";
```

## Highlights

- Links, `<button>`s and `<tp-button>`s are its items as they are; any other element is one with `role="menuitem"`.
- The keys of a menu: arrows, Home / End, type-ahead, Enter, Space, Escape, Tab.
- One menu can serve every row of a list, by right click and from each row's button.
- `<tp-menu-context-data>` shows a `data-*` value of that row, without a line of code.
- A `<tp-menu>` in a `<tp-menu>` is a submenu.
- Works with a mouse, a keyboard and a finger, long press on an iPhone included.
- Stays on the screen: it goes to the other side of its button, moves in from the edge, and scrolls when it is too long.
- A closed menu costs nothing, and its content is not touched.

## Attributes

| Attribute  | Type / values | Default | Description |
| ---------- | ------------- | ------- | ----------- |
| `target`   | CSS selector | _(the parent, when there is no `context`)_ | The button that opens the menu, in the menu's own tree. When the match is no button, the first button in it is. |
| `context`  | CSS selector, or empty for the parent | _(none)_ | The area whose right click (menu key, Shift+F10, long press) opens the menu at the pointer. |
| `position` | the [`<tp-popover>` syntax](../popover/README.md#position-grammar) | `start to start / top to bottom`; a submenu `start to end / top to top` | Where it goes next to its button. |
| `open`     | boolean | `false` | Whether it is shown. Setting it shows or hides it; it follows however else that happens. |

The `anchor` property takes an element instead of a selector and wins over `target`. `openContext` is the `context` element the menu is open for.

## Items

| Content | What it does |
| ------- | ------------ |
| `<a href>`, `<button>`, `<tp-button>` | An item. A `<button>` without a `type` becomes `type="button"`, so it does not submit a form around it. |
| any element with `role="menuitem"` | An item. It takes the focus, and Enter and Space click it. |
| `role="menuitemcheckbox"`, `role="menuitemradio"` with `aria-checked` | An item with a state. The app changes `aria-checked` in the item's `click`. |
| `<hr>`, headings, text, `role="group"` | Anything else may sit among the items. |

- `disabled` items are skipped. An item with `aria-disabled="true"` can be reached and read, and does nothing.
- Choosing an item closes the menu **before** its own `click` listeners run, and the focus is back on the menu's button by then. So a dialog opened by an item gives the focus back to that button when it closes.
- The menu stays open for a `menuitemcheckbox` (Enter also closes), and for an item with `data-keep-open`.
- Items may come later: they join the open menu, and while there is none, the menu itself has the focus.

## The button

With neither `target` nor `context`, the menu belongs to its parent element, and the first button in there opens it:

```html
<div class="toolbar">
  <button>More</button>
  <tp-menu>…</tp-menu>
</div>
```

The menu writes `aria-haspopup`, `aria-expanded` and `aria-controls` on its button, and is named after the button unless it has an `aria-label` or `aria-labelledby`. A click, Enter, Space and ↓ open it on the first item, ↑ on the last one.

## Right click

```html
<div class="card">
  …
  <tp-menu context>…</tp-menu>
</div>
```

`context` alone means right click only: no button opens this menu. With `target` as well, both open the same one. Since nothing on the screen tells of a right click, offer the same choices from a button too.

The browser's own menu stays where people need it: in text fields, on selected text, and with Shift held down.

### One menu for every row

Both selectors may match many elements, also ones added later:

```html
<ul>
  <li class="row" data-id="1" data-title="Invoice">
    Invoice <button class="more" aria-haspopup="menu" aria-label="More for Invoice">⋯</button>
  </li>
  <!-- … -->
</ul>

<tp-menu id="row-menu" context=".row" target=".more">
  <button data-action="rename">Rename…</button>
  <button data-action="delete">Delete <tp-menu-context-data name="title"></tp-menu-context-data>…</button>
</tp-menu>
```

`tp-menu-open` says which row it is, whether it was right-clicked or its button was used:

```ts
rowMenu.addEventListener("tp-menu-open", event => {
  row = event.context; // the .row
});
```

- `<tp-menu-context-data name="title">` shows `data-title` of that row as plain text. It is there before the menu shows and follows the attribute while it is open.
- The row has `data-menu-open` while its menu is open, to highlight it.
- Write `aria-haspopup="menu"` on the buttons yourself: the menu only does so for the first one and for the ones it was opened with.
- `event.preventDefault()` keeps the menu closed; after a right click the browser's own menu shows.

## Submenus

A menu in a menu, with an item as its target:

```html
<tp-menu target="#more">
  <button>Open</button>
  <button id="move">Move to</button>
  <tp-menu target="#move">
    <button>To do</button>
    <button>Done</button>
  </tp-menu>
</tp-menu>
```

It opens to the side with a hover, a click, Enter or →, and closes with ← or Escape (swapped in right-to-left text). Where there is no room beside it, as on a phone, it lies over its parent, and a tap on what still shows of the parent goes back.

## Events

| Event | When |
| ----- | ---- |
| `tp-menu-open` | Right before it shows. `context` is the element it is for, `button` the one it was opened with. Cancelable, does not bubble. |
| `click` on an item | It was chosen, with the pointer or the keyboard. |
| `toggle` | The native event of a popover, after it showed or hid. |

## Styling

The menu and its items are in your document, so your classes and rules apply. The focus follows the mouse: style `:focus` and there is one highlight, whatever moves it.

```css
tp-menu {
  margin-block: 4px; /* the gap to its button */
  padding: 4px;
  border: 1px solid #ddd;
  border-radius: 8px;
}
tp-menu [role^="menuitem"]:focus { background: #eef; outline: none; }
tp-menu [aria-expanded="true"] { background: #f5f5f5; }
.row[data-menu-open] { background: #f5f5f5; }
```

The menu's own rules (its place, its largest height) are in `@layer base`, so any of yours win. A sheet at the bottom of a phone:

```css
@media (width < 40rem) {
  tp-menu { inset: auto 0 0; width: auto; max-width: none; margin: 0; }
}
```

## Server rendering

Write the native `popover` attribute in the HTML, so the menu is hidden before its script runs:

```html
<tp-menu target="#more" popover="manual">…</tp-menu>
```

## When it is not a menu

- **The navigation of a site** is a list of links. Use [`<tp-popover>`](../popover/README.md) or `<details>`.
- **A form or a field in a panel** needs the arrow keys and Tab for itself: a `<tp-popover role="dialog" focus-on-open>`.
- **The value of a field** is a [`<tp-select>`](../select/README.md).
- **Tools pressed again and again** are better off as buttons that stay on the screen.

## Browser support

Requires the native Popover API (Safari / iOS 17, Chrome 114, Firefox 125). Safari on iOS has no `contextmenu` event: there a finger that rests for half a second opens the menu, through [`tpcontextmenu`](../../../dom-utils/README.md) of `@telperion/dom-utils`, and the areas of `context` get no link preview or text selection from it. Firefox always shows its own menu for Shift + right click.
