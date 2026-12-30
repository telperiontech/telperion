# @telperion/elements

[![npm version](https://badge.fury.io/js/@telperion%2Felements.svg)](https://badge.fury.io/js/@telperion%2Felements)
[![Build Status](https://github.com/telperiontech/telperion/actions/workflows/elements.publish.yml/badge.svg)](https://github.com/telperiontech/telperion/actions/workflows/elements.publish.yml)
[![npm](https://img.shields.io/npm/dm/@telperion/elements.svg)](https://www.npmjs.com/package/@telperion/elements)

A collection of custom web components built with [Lit Elements](https://lit.dev/). This library provides a suite of reusable, framework-independent web components for modern web applications.

**Documentation:** [open-source.telperion.tr/elements](https://open-source.telperion.tr/elements)

**Try it:** [open the example in StackBlitz](https://stackblitz.com/github/telperiontech/telperion/tree/main/libs/elements/example?file=index.html): a form, an accordion, a dialog and a live date in plain HTML.

## ✨ Features

- 🌐 **Framework Independent**: Built as custom web elements, works with any framework (React, Vue, Angular, Vanilla JS)
- 🔧 **Custom Components**: A growing collection of useful web components
- 🎨 **CSS Custom Properties**: Rich CSS variable support for styling
- 📦 **Modular**: Import only the components you need
- 🔄 **Reactive**: Built on Lit's reactive properties system
- 🎯 **TypeScript**: Full TypeScript support with type definitions

## 📦 Installation

```bash
npm install @telperion/elements
```

```bash
yarn add @telperion/elements
```

```bash
pnpm add @telperion/elements
```

> **Tailwind v4 consumers:** some elements (e.g. `<tp-icon>`) render Tailwind utility classes from inside the published package. Add `@source "@telperion/elements";` to your Tailwind entry CSS so the JIT scanner picks them up. See each module's README for details.

## 🚀 Usage

```typescript
import '@telperion/elements';

// Use the components in your HTML
```

### Loading via `<script>` tag (no bundler)

Every component module ships a self-contained, minified IIFE bundle that you can load directly from a CDN with a classic `<script>` tag &mdash; no bundler, no `import`, no npm install.

Use the **explicit `/iife/...` path** so the CDN serves the standalone bundle (subpath shorthand like `/icon` resolves to the ESM build via the package `exports` map and will not run as a classic script):

```html
<!-- All elements registered (TelperionElements global) -->
<script src="https://unpkg.com/@telperion/elements/iife/elements.js"></script>

<!-- Or just the icon module (TelperionElements.Icon) -->
<script src="https://unpkg.com/@telperion/elements/iife/icon/index.js"></script>

<!-- Or just the router module (TelperionElements.Router) -->
<script src="https://unpkg.com/@telperion/elements/iife/router/index.js"></script>

<!-- Or just the drag-and-drop module (TelperionElements.DragDrop) -->
<script src="https://unpkg.com/@telperion/elements/iife/drag-drop/index.js"></script>

<!-- Or just the details-set module (TelperionElements.DetailsSet) -->
<script src="https://unpkg.com/@telperion/elements/iife/details-set/index.js"></script>

<!-- Or just the popover module (TelperionElements.Popover) -->
<script src="https://unpkg.com/@telperion/elements/iife/popover/index.js"></script>

<!-- Or just the menu module (TelperionElements.Menu) -->
<script src="https://unpkg.com/@telperion/elements/iife/menu/index.js"></script>

<!-- Or just the select module (TelperionElements.Select) -->
<script src="https://unpkg.com/@telperion/elements/iife/select/index.js"></script>

<!-- Or just the button module (TelperionElements.Button) -->
<script src="https://unpkg.com/@telperion/elements/iife/button/index.js"></script>

<!-- Or just the portal module (TelperionElements.Portal) -->
<script src="https://unpkg.com/@telperion/elements/iife/portal/index.js"></script>

<!-- Or just the date module (TelperionElements.Date) -->
<script src="https://unpkg.com/@telperion/elements/iife/date/index.js"></script>

<!-- Or just the duration module (TelperionElements.Duration) -->
<script src="https://unpkg.com/@telperion/elements/iife/duration/index.js"></script>

<!-- The code module (TelperionElements.Code) — not included in elements.js; grammars load from jsDelivr -->
<script src="https://unpkg.com/@telperion/elements/iife/code/cdn.js"></script>

<!-- The mermaid module (TelperionElements.Mermaid) — not included in elements.js; Mermaid loads from jsDelivr -->
<script src="https://unpkg.com/@telperion/elements/iife/mermaid/cdn.js"></script>

<!-- The qr module (TelperionElements.Qr) — not included in elements.js; the encoder is bundled in -->
<script src="https://unpkg.com/@telperion/elements/iife/qr/index.js"></script>
```

Each per-module bundle is fully self-contained: side-effect imports register the custom elements as soon as the script is evaluated. jsDelivr (`https://cdn.jsdelivr.net/npm/@telperion/elements/iife/...`) and other npm CDNs work the same way.

A page may load the package more than once, e.g. a micro frontend host and its remotes with a copy each. The copy that loads first registers a tag and the others leave it alone, so every part of the page gets that version: keep the host's up to date.

> The package also declares a non-standard `"script"` export condition pointing at these files for tooling that wants to discover them programmatically, but no browser or major CDN currently resolves it &mdash; always use the full `/iife/...` path in `<script src>`.

## 📚 Components

### Icon

A framework-agnostic icon element with two families: Material Symbols and Simple Icons (brand icons).

**Includes:**
- `<tp-icon>` &mdash; renders a single glyph from the chosen family

**Features:**
- **Material Symbols**: three variants (`outlined`, `round`, `sharp`) and all four variable-font axes exposed as attributes (`filled`, `grade`, `weight`, `optical-size`)
- **Simple Icons** (`family="simple-icons"`): brand icons (YouTube, LinkedIn, GitHub, …) loaded on demand from `cdn.simpleicons.org` into a single shared `<svg>` sprite &mdash; one HTTP request per slug, ever; auto `aria-label` from the brand title; `tp-icon-load` / `tp-icon-error` events; configurable base URL for self-hosting
- **theSVG** (`family="thesvg"`): multi-color, multi-variant brand icons from [thesvg.org](https://thesvg.org) (~5,600 SVGs). Lazy-fetched into the shared sprite with per-symbol id namespacing so multi-gradient logos coexist without collisions. `variant` attribute selects `default` / `mono` / `wordmark` / …; `tp-icon-load` / `tp-icon-error` events fire with `{ family, slug, variant, viewBox, title }`; configurable base URL.
- **Custom icon sets** (`IconSets.register(name, { resolve })`): any SVG source &mdash; your own files, or markup bundled into the app with no request at all &mdash; as `<tp-icon family="name" slug="…">`. Registration order doesn't matter; markup is sanitised and id-namespaced
- Light-DOM rendering so consumer styling (Tailwind, CSS variables, color/size) "just works"
- Material Symbols fonts loaded via the Google Fonts CSS API &mdash; no broken hash URLs when Google rotates them &mdash; or from your own files with `MaterialSymbols.setSource()`

#### JS/TS
```ts
import "@telperion/elements/icon";
```

#### CSS
```css
@import "@telperion/elements/icon/material-symbols.css";
```

#### HTML
```html
<tp-icon>home</tp-icon>
<tp-icon variant="round" filled weight="700">favorite</tp-icon>
<tp-icon family="simple-icons" slug="facebook" style="color:#1877F2"></tp-icon>
<tp-icon family="thesvg" slug="google" variant="wordmark"></tp-icon>
```

[Icon Documentation →](./src/icon/README.md)

---

### Router Components

A complete client-side routing solution for single-page applications, built with declarative web components.

**Includes:**
- `<tp-router>` - Main router component managing URL matching and navigation
- `<tp-route>` - Route definitions with URLPattern syntax for path matching
- `<tp-router-outlet>` - Content rendering outlet for active routes
- `<tp-router-link>` - Navigation links with automatic active state detection
- `<tp-route-config>` - Global router configuration

**Features:**
- Template-based routing without JavaScript configuration
- Multiple history strategies (browser, hash, memory)
- Dynamic route parameters and wildcards
- Relative path navigation
- Automatic active link detection
- Signal-based reactive updates

[Router Documentation →](./src/router/README.md)

---

### Details Set

A grouping element for native `<details>` that limits how many are open at
once, stacks them or puts them side by side, supports cloned summary markers, and offers marker-only toggling.

**Includes:**
- `<tp-details-set>` &mdash; manages direct-child `<details>` elements

**Features:**
- `max-open-items` attribute &mdash; FIFO eviction when the cap is exceeded (`0` = unlimited)
- `min-open-items` attribute &mdash; keeps at least this many children open (`0` = all may be closed)
- `orientation="block" | "inline"` &mdash; content opens below its summary, or next to it with the children side by side
- Declarative summary markers via `<template summary-marker index="…">` direct children &mdash; cloned into every direct-child `<summary>` at the requested splice index; multiple templates and dynamic add/remove supported
- Cloned marker elements are auto-tagged with `tp-summary-marker` so the native disclosure triangle is hidden and CSS can style markers state-aware (`details[open] > summary > [tp-summary-marker]`)
- `toggle-on="summary" | "marker"` (set-level + per-`<details>` override) &mdash; restrict toggling to clicks on the marker (keyboard activation always works; falls back to summary-toggle when no marker is present)
- `tp-details-set-change` event with `{ opened, closed }` arrays
- Light-DOM rendering; modern CSS (`::details-content`, `interpolate-size`) opt-in for animated open/close

#### JS/TS
```ts
import "@telperion/elements/details-set";
```

#### HTML
```html
<tp-details-set max-open-items="1" toggle-on="marker">
  <template summary-marker index="0"><span class="chev">▸</span></template>
  <details><summary>One</summary>...</details>
  <details><summary>Two</summary>...</details>
</tp-details-set>
```

[Details Set Documentation →](./src/details-set/README.md)

---

### Drag & Drop

Declarative drag and drop on top of the native HTML Drag and Drop API. The dragged element itself follows the pointer (no browser ghost image) and animates into its drop target, or back home.

**Includes:**
- `<tp-drag>` &mdash; a draggable element
- `<tp-drag-handle>` &mdash; restricts where its `<tp-drag>` can be grabbed
- `<tp-dropzone>` &mdash; a drop target

**Features:**
- Style the drag with plain CSS: `[dragging]`, `[dragend]`, `[dropaccepted]` on the element; `[acceptabledrag]`, `[itemdragged]` on drop zones
- `accept="task, bug"` filters drop zones by the dragged element's `name`
- `event.acceptDrop(rect)` animates the element into a target rectangle; move it in the DOM on `tp-dropzone-drop-end`
- `data-drag-*` attributes travel with the drag as `event.dragData`
- `replaceclone` leaves a placeholder in place while the element is away
- Typed, bubbling `DragDropEvent`s for every step of the drag

#### JS/TS
```ts
import "@telperion/elements/drag-drop";
```

#### HTML
```html
<tp-drag name="task" data-drag-id="42" replaceclone>Write the docs</tp-drag>

<tp-dropzone name="done" accept="task">Done</tp-dropzone>
```

[Drag & Drop Documentation →](./src/drag-drop/README.md)

---

### Popover

Framework-agnostic popover element built on the native [Popover API](https://developer.mozilla.org/docs/Web/API/Popover_API) and [CSS Anchor Positioning](https://developer.mozilla.org/docs/Web/CSS/CSS_anchor_positioning). Placement is **pure CSS** — JavaScript only parses attributes, resolves the anchor, and (optionally) wires triggers.

**Includes:**
- `<tp-popover>` &mdash; auto-applies the native `popover` attribute and anchors itself via CSS

**Features:**
- Auto `popover` attribute (`auto` by default; switch with `mode="manual"`)
- Anchor resolved from a `target` querySelector string, falling back to `parentElement`
- Declarative `position` syntax with three forms:
  - Full: `<pop-inline> to <target-inline> / <pop-block> to <target-block>`
  - Two-keyword: `<inline> / <block>` (e.g. `center / top`)
  - Single axis or single keyword (e.g. `top to bottom`, `start`, `bottom`)
- Inline keywords: `start | center | end`; block keywords: `top | middle | bottom`
- Optional `trigger="click" | "hover"` (hover also opens on focus)
- `focus-on-open` focuses the first `[autofocus]` (or focusable) element on open, also in cross-origin subframes where the native `autofocus` is blocked
- Use plain CSS `margin` on the popover for a gap from its anchor
- Automatic edge-flipping via the default `position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline` (override with `position-try-fallbacks: none`)
- Light-DOM rendering; no JS positioning loop

#### JS/TS
```ts
import "@telperion/elements/popover";
```

#### HTML
```html
<div>
  <button>Anchor</button>
  <tp-popover position="top">Above the parent.</tp-popover>
</div>

<button id="trigger">Click me</button>
<tp-popover target="#trigger" position="start / bottom" trigger="click">
  Anchored via target="#trigger".
</tp-popover>
```

[Popover Documentation →](./src/popover/README.md)

---

### Menu

A list of choices that opens from a button, from a right click, or from both, with the behaviour of a menu and no look of its own.

**Includes:**
- `<tp-menu>` &mdash; the menu; one inside another is a submenu
- `<tp-menu-context-data>` &mdash; shows a `data-*` value of the row a shared menu was opened for

**Features:**
- Links, `<button>`s and `<tp-button>`s are its items; any other element is one with `role="menuitem"`
- Arrow keys, Home / End, type-ahead, Enter, Space, Escape and Tab, right-to-left text included
- `context` opens it by right click, the menu key, or a long press (also on iOS); one menu can serve every row of a list
- Focus goes to the items and back to the button, also when an item opens a dialog
- Checkbox items and `data-keep-open` keep it open
- Stays inside the screen, and scrolls when it is too long

#### JS/TS
```ts
import "@telperion/elements/menu";
```

#### HTML
```html
<button id="more">More</button>
<tp-menu target="#more">
  <a href="/settings">Settings</a>
  <button>Rename…</button>
</tp-menu>

<!-- One menu for every row, by right click and from the row's button -->
<tp-menu context=".row" target=".row .more">
  <button>Delete <tp-menu-context-data name="title"></tp-menu-context-data>…</button>
</tp-menu>
```

[Menu Documentation →](./src/menu/README.md)

---

### Select

Form-associated, framework-agnostic selectbox built on `<tp-popover>`. Unlike the native `<select>`, it holds any HTML among its `<tp-option>`s (wrappers, headings, separators, links, buttons), and its panel and control (the closed part: a search field, chips) can be replaced entirely, so one element covers every picker of an app, an organization switcher with a "Create organization" link included. Single-select by default; switches to multi-select with FIFO eviction via `max`. The selected values are the chosen ones that a registered `<tp-option>` carries, and the live state (`options`, `values`, `activeOption`, `open`) is exposed with events, so frameworks build complex pickers (virtual lists, categories, search) on it.

**Includes:**
- `<tp-select>` &mdash; the selectbox itself
- `<tp-option>` &mdash; a single selectable item
- `<tp-selected-content>` &mdash; live mirror of the current selection (used as the control label by default)

**Features:**
- Any HTML in the panel: `<tp-option>`s at any depth, with content that is not an option (headings, separators) and actions (plain links and buttons, which are never selected) between them
- Form-associated custom element with full `<form>` integration via `ElementInternals` (`name`, `disabled`, `required`, reset/restore callbacks, `validity`)
- `max` attribute &mdash; `1` for single-select, any positive integer for multi-select with FIFO eviction at the cap, or `infinite` for unbounded selection
- `min` attribute &mdash; lower-bound floor; user-driven deselection is ignored once the selection size hits `min`
- Single-select submits a string; multi-select submits a `FormData` with one entry per value (matching native `<select multiple>`)
- Accessible: WAI-ARIA select-only combobox (roles and states, keyboard with type-ahead, `<label>` / `aria-label` / `aria-labelledby` naming), checked with axe-core; Angular forms through `SelectValueAccessorDirective` in `@telperion/ng-pack/forms`
- Auto-closes the popover when a selection fills the quota; stays open while accumulating in multi-select
- Three slots: `slot="control"` (replace the control, interactive content included; `toggle-on` and `anchor` say which clicks open the panel and what it is placed against), `slot="popover"` (replace panel content while keeping `<tp-option>` children registered for selection / keyboard / validation / submission), and the default slot (option list)
- `<tp-selected-content>` works anywhere in the descendant composed tree &mdash; including across shadow DOM boundaries
- Signal-driven re-rendering via `withSignals` of `@telperion/lit-kit` &mdash; no manual change listeners
- Palette-driven selection highlight via the shared shade-mixer mixin: pick a `color` token (`primary`, `secondary`, `success`, &hellip;) and tune intensity with `shade` (`0`&ndash;`1000`); tints the selected option (`--tp-select-selection-color`)
- Framed default look (full-width control, panel at least as wide as the control), every value a `--tp-select-*` variable in `@layer base`, so variables, `::part()` and plain `tp-option` rules override it without `!important`

#### JS/TS
```ts
import "@telperion/elements/select";
```

#### HTML
```html
<tp-select name="fruit" required placeholder="Pick a fruit">
  <tp-option value="apple">Apple</tp-option>
  <tp-option value="banana">Banana</tp-option>
  <tp-option value="cherry">Cherry</tp-option>
</tp-select>

<!-- Multi-select with FIFO cap of 3 -->
<tp-select name="tags" max="3">…</tp-select>

<!-- Unbounded multi-select -->
<tp-select name="tags" max="infinite">…</tp-select>
```

[Select Documentation →](./src/select/README.md)

---

### Fan

Form-associated single select that folds like a hand fan. Closed, it shows only the selected option; opened, the other options spread out around it while it stays in place; once one is picked, the strip slides the new one into place and folds up again. Holds the same `<tp-option>`s as `<tp-select>`.

**Includes:**
- `<tp-fan>` &mdash; the fan itself (with `<tp-option>` children)

**Features:**
- Always has a selection: without a `value`, or when the selected option goes away, the first enabled option is selected; picking the selected one again only folds the strip
- `axis="inline"` (default) runs the options along the line, `axis="block"` stacks them; both follow the writing mode and direction, like CSS logical properties
- The open strip slides along until it fits in the viewport, and follows the page while it scrolls
- Animated with CSS transitions (`--tp-fan-duration`, `--tp-fan-easing`), none with `prefers-reduced-motion`
- Without any option: an empty, disabled trigger (fill `slot="empty"`), left out of the form
- Accessible: WAI-ARIA select-only combobox with an oriented listbox, keyboard along the axis with type-ahead, checked with axe-core
- Palette-driven selection tint (`color`, `shade`) and every value a `--tp-fan-*` variable in `@layer base`

#### JS/TS
```ts
import "@telperion/elements/fan";
```

#### HTML
```html
<tp-fan name="size" value="m" aria-label="Size">
  <tp-option value="s">S</tp-option>
  <tp-option value="m">M</tp-option>
  <tp-option value="l">L</tp-option>
</tp-fan>

<!-- Stacked options -->
<tp-fan name="priority" axis="block">…</tp-fan>
```

[Fan Documentation →](./src/fan/README.md)

---

### Button

Framework-agnostic, form-associated button built with Lit. Behaves like the native `<button>` element — tab-selectable, activates on `Space` / `Enter`, and submits or resets its containing form via `type="submit"` / `type="reset"`.

**Includes:**
- `<tp-button>` &mdash; the button itself

**Features:**
- Four variants: `solid` &middot; `outline` &middot; `ghost` &middot; `text` (`ghost` is `outline` without the border)
- Form-associated via `ElementInternals` &mdash; `type="submit"` calls `form.requestSubmit()`, `type="reset"` calls `form.reset()`, and `.form` mirrors `HTMLButtonElement.form`
- The submitter of its form, like a native button: `name` / `value` join the form data, `value` is the `returnValue` of a dialog closed by `form[method=dialog]`, and `formaction`, `formenctype`, `formmethod`, `formnovalidate` and `formtarget` work
- Tab-selectable out of the box (`tabindex="0"`); `disabled` removes the button from the tab order, blocks click/keyboard activation, and sets `aria-disabled`
- `Space` / `Enter` activation matching native button semantics (`Enter` on press, `Space` on release)
- Submits or resets after all `click` listeners, so `preventDefault()` in any of them stops it; a disabled `<fieldset>` disables the button
- Implicit submission: `Enter` in a text field clicks the form's first submit button when it is a `<tp-button type="submit">` (and submits nothing while it is disabled), as browsers do for native buttons
- Announces `role="button"` to assistive technology through element internals
- Link mode with `href` (plus `target`, `rel`, `download`): a real `<a href>` wraps the content and covers the button, so it is a link to the browser and assistive technology (middle-click, open in new tab, works under `form-action 'self'` for URLs that redirect elsewhere) while it looks like any `<tp-button>`; `type` does not apply
- Toggle buttons with `pressed` (`true` / `false` / `null`), announced as `aria-pressed` through element internals, so the host needs no ARIA attribute (attribute-based checkers such as axe cannot see element-internals roles; see the README)
- Palette-driven color via the shared `ShadeMixerLitElement` mixin: pick a `color` token (`primary`, `secondary`, `success`, &hellip;) and tune intensity with `shade` (`0`&ndash;`1000`, `500` is the base color); `mixer` (`none` / `black` / `white`) is auto-derived from `shade`
- **Themable design system**: every palette token (`--tp-color-primary`, `--tp-color-success`, &hellip;) is overridable at `:root` or any ancestor; add brand-specific names with a single rule (`tp-button[color="brand"] { --tp-element-color: …; }`)
- Styled in the document and the content stays in the light DOM (slotted into the anchor), so consumer styling (Tailwind, CSS variables, design tokens) applies directly; pure-CSS hover, focus, and active transitions

#### JS/TS
```ts
import "@telperion/elements/button";
```

#### HTML
```html
<tp-button>Click me</tp-button>
<tp-button variant="outline" color="success">Save</tp-button>
<tp-button variant="ghost" color="primary">Cancel</tp-button>
<tp-button variant="text" color="danger" disabled>Delete</tp-button>

<form>
  <input name="email" type="email" required />
  <tp-button type="submit" color="primary">Subscribe</tp-button>
  <tp-button type="reset" variant="outline">Reset</tp-button>
</form>

<tp-button href="/docs" variant="outline">Read the docs</tp-button>
```

[Button Documentation →](./src/button/README.md)

---

### Portal

Render content somewhere else in the document. Children of `<tp-portal>` are **moved** (not cloned) into the `<tp-portal-outlet>` with the same `name`, so listeners, element state and framework bindings keep working.

**Includes:**
- `<tp-portal>` &mdash; declares the content and the outlet `name` to render into
- `<tp-portal-outlet>` &mdash; the render target
- `<tp-portal-outlet-fallback>` &mdash; default content of an outlet, shown while nothing is projected

**Features:**
- Same nodes, moved: state and bindings survive; uses the state-preserving `moveBefore()` where supported
- Framework-safe: `appendChild` / `insertBefore` / `removeChild` / `replaceChild` / `textContent` / `innerHTML` on the portal are forwarded to the outlet, so React, Angular, Vue and Lit keep reconciling without errors
- Connection order doesn't matter; content returns to the portal when the outlet leaves
- Several portals per outlet (in connection order); the most recent outlet of a name wins, the previous one takes over when it leaves
- Reflected `projected` (portal) and `active` (outlet) attributes for styling
- Declarative fallback content per outlet via `<tp-portal-outlet-fallback>`

#### JS/TS
```ts
import "@telperion/elements/portal";
```

#### HTML
```html
<tp-portal name="foo">
  Foo Text
  <section>Foo inner content</section>
</tp-portal>

<tp-portal-outlet name="foo"></tp-portal-outlet>
```

[Portal Documentation →](./src/portal/README.md)

---

### Dialog

A modal dialog whose state is the `open` property, built on the native `<dialog>`.

**Features:**
- `open` shows it as a modal (`showModal()`) and closes it; reflected as an attribute
- When the user closes it (`Esc`, the backdrop with `closedby="any"`, a `form[method=dialog]` in its content) `open` turns `false` and `tp-dialog-close` fires with `{ returnValue }`; closing it from outside fires nothing
- `closedby` (`any` / `closerequest` / `none`) forwarded to the native dialog
- Slotted `form[method=dialog]` closes it with the `value` of the submitter (a native `<button>` or a `<tp-button type="submit">`), as with a native dialog
- Every close gives the focus back to the element that had it on open, also when that was an `<iframe>` (where the native dialog leaves the focus on `body`)
- Confirm dialogs are plain content plus buttons; themed through `--tp-dialog-*` variables and `::part(dialog)`

#### JS/TS
```ts
import "@telperion/elements/dialog";
```

#### HTML
```html
<tp-dialog open label="Delete item">
  <form method="dialog">
    <p>Delete this item?</p>
    <button value="cancel">Cancel</button>
    <button value="confirm">Delete</button>
  </form>
</tp-dialog>
```

[Dialog Documentation →](./src/dialog/README.md)

---

### Copy

A button that copies a text to the clipboard; `<tp-code copyable>` uses it for its copy button.

**Features:**
- Copies `value` with the async Clipboard API, falling back to `execCommand("copy")` in insecure contexts
- Icon turns into a check and `copied` is reflected for `duration` ms, so the success state is stylable
- Optional visible label in the default slot; `label` / `copied-label` name the button for assistive technology
- Unstyled inner button that fills the host: style the host with classes or utility CSS
- Fires `tp-copy` with `{ value, success }`

#### JS/TS
```ts
import "@telperion/elements/copy";
```

#### HTML
```html
<tp-copy value="pnpm add @telperion/elements"></tp-copy>
<tp-copy value="bcn_..." label="Copy the token">Copy</tp-copy>
```

[Copy Documentation →](./src/copy/README.md)

---

### Range

A form-associated slider for a number between `min` and `max`, like `<input type="range">` with parts to style.

**Features:**
- `role="slider"` with value, bounds and value text through `ElementInternals`; named by its `<label>`
- Pointer drag anywhere on the track; Arrow keys, Page Up / Page Down, Home / End
- Native `input` and `change` events; submitted with its form, restored on reset, disabled by a `<fieldset>`
- Decimal-safe steps (`0.1 + 0.2` is `0.3`); `track`, `progress` and `thumb` parts and `--tp-range-fill`

#### JS/TS
```ts
import "@telperion/elements/range";
```

#### HTML
```html
<label>Volume <tp-range name="volume" min="0" max="100" value="40"></tp-range></label>
```

[Range Documentation →](./src/range/README.md)

---

### Announcer

A polite live region that says each announcement to screen readers ("Saved", "3 results").

**Features:**
- Every announcement is a new node, so the same text said twice is read twice
- `message` attribute (each new value is said) or `announce(text)` (every call is said)
- Visually hidden unless `visible`; `role="status"`, `aria-live="polite"` and `aria-atomic="true"` unless the page sets them otherwise

#### JS/TS
```ts
import "@telperion/elements/announcer";

document.querySelector("tp-announcer").announce("Saved");
```

#### HTML
```html
<tp-announcer message="3 results"></tp-announcer>
```

[Announcer Documentation →](./src/announcer/README.md)

---

### Date

A localized date/time, optionally live. Zero dependencies: formatting is built on `Intl`.

**Features:**
- Date from the text content, the `datetime` attribute or the `value` property; ISO 8601, epoch ms, or numeric dates in the locale's order (`22/01/2024` under `lang="tr"`)
- `input-format` for any other layout (moment-style tokens: `DD/MM/YYYY HH:mm`)
- `format`: `Intl` presets (`short` … `full`), `relative` ("3 minutes ago"), or a moment-style pattern with localized month/weekday names
- `locale` (defaults to the nearest `lang`) and `time-zone` (IANA)
- Empty or invalid input shows the current time; invalid input also sets `invalid` and fires `tp-date-invalid`
- Live dates tick on a shared, boundary-aligned clock at the cadence the format needs (seconds only when `ss` is shown); fixed absolute dates never tick; paused while the tab is hidden

#### JS/TS
```ts
import "@telperion/elements/date";
```

#### HTML
```html
<tp-date format="DD MMMM YYYY">2024-01-22</tp-date>
<tp-date format="HH:mm:ss"></tp-date>
<tp-date format="relative" datetime="2024-01-22T14:30:00Z"></tp-date>
```

[Date Documentation →](./src/date/README.md)

---

### Duration

An amount of time (`3m 20s`): fixed, counting up or counting down. Formatting is `formatDuration` from `@telperion/js-utils`.

**Features:**
- `value` in milliseconds, or the time from `since` to `until`
- `since` alone counts up; `until` alone is a countdown that stops at zero and fires `tp-duration-end` once
- `format`: `short` (`3m 20s`), `long` (`3 minutes, 20 seconds`, in the nearest `lang`) or `clock` (`3:20`); `units` sets how many units show
- Renders `<time datetime="PT3M20S">`; live durations are a `timer` to screen readers, not announced every second
- Ticks on the clock shared with `<tp-date>`, paused while the tab is hidden; the end of a countdown is on time either way

#### JS/TS
```ts
import "@telperion/elements/duration";
```

#### HTML
```html
<tp-duration value="200000"></tp-duration>
<tp-duration since="2024-01-22T14:30:00Z"></tp-duration>
<tp-duration until="2099-01-01T00:00:00Z" format="clock"></tp-duration>
```

[Duration Documentation →](./src/duration/README.md)

---

### Code

Syntax-highlighted code, inline or as a block, powered by [Shiki](https://shiki.style). Every Shiki language (~240 ids and aliases) loads lazily on first use.

**Features:**
- `inline` (default) and `block` variants
- Block extras: `line-numbers` (+ `line-start`), `highlight-lines="2, 4-6"`, `copyable`, and a `label` above the code (text, or markup in its slot)
- Themed entirely through `--tp-code-*` CSS variables, with defaults derived from the shared `--tp-color-*` palette
- Source from text content, a `<template>` child (HTML samples, no escaping), or the `code` property; light-DOM changes re-highlight
- Server-renderable: code passed as text content is in the server HTML (SSR/SSG) and renders once the element upgrades
- Plain text renders instantly and is swapped for highlighted tokens without layout shift

> `<tp-code>` is not part of the root `@telperion/elements` import (its grammars would bloat the all-in-one bundle). Import `@telperion/elements/code` explicitly.

#### JS/TS
```ts
import "@telperion/elements/code";
```

#### HTML
```html
<p>Run <tp-code language="sh">pnpm install</tp-code> first.</p>

<tp-code variant="block" language="ts" line-numbers highlight-lines="2" copyable>
  const answer = 42;
  console.log(answer);
</tp-code>
```

[Code Documentation →](./src/code/README.md)

---

### Mermaid

[Mermaid](https://mermaid.js.org) diagrams (flowchart, sequence, class, state, ER, Gantt, …) rendered to SVG. Mermaid loads lazily on the first diagram of the page.

**Features:**
- Mermaid's `base` theme, colored from `--tp-mermaid-*` CSS variables with defaults derived from the shared `--tp-color-*` palette
- Source from text content, a `<template>` child (`-->` and `<br/>` as written), or the `code` property; light-DOM changes re-render
- `securityLevel: "strict"`; a source that does not parse shows the error and the source
- `label` exposes the diagram as one image with an accessible name

> `<tp-mermaid>` is not part of the root `@telperion/elements` import (Mermaid would bloat the all-in-one bundle). Import `@telperion/elements/mermaid` explicitly.

#### JS/TS
```ts
import "@telperion/elements/mermaid";
```

#### HTML
```html
<tp-mermaid label="Request flow">
  <template>
    flowchart LR
      browser -- HTTPS --> caddy[Caddy] --> app
  </template>
</tp-mermaid>
```

[Mermaid Documentation →](./src/mermaid/README.md)

---

### QR code

A QR code for a value (a link, an `otpauth://` URL, …), drawn as one crisp SVG path. The `qrcode` encoder loads lazily, on the first non-empty value.

**Features:**
- One `<path>` for the dark modules with `shape-rendering="crispEdges"`: sharp at any size, the width comes from CSS
- `error-correction` (`L` / `M` / `Q` / `H`, default `M`) and `margin` (quiet zone in modules, default 4)
- `label` exposes the code as one image with an accessible name
- Black on white by default, themeable with `--tp-qr-color` / `--tp-qr-background`
- A value too long for the level draws nothing and fires `error` instead of throwing

> `<tp-qr>` is not part of the root `@telperion/elements` import, so pages that never draw a QR code never load the encoder. Import `@telperion/elements/qr` explicitly.

#### JS/TS
```ts
import "@telperion/elements/qr";
```

#### HTML
```html
<tp-qr value="https://example.com/pair?code=123" label="Pairing link" style="width: 12rem"></tp-qr>
```

[QR Code Documentation →](./src/qr/README.md)

---

This library is actively being developed. More components will be added over time.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## 📄 License

MIT © [Telperion Technology](https://github.com/telperiontech)
