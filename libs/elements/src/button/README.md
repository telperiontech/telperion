# `<tp-button>`

Framework-agnostic, form-associated button web component built with [Lit](https://lit.dev/). Behaves like the native `<button>` element &mdash; tab-selectable, activates on `Space` / `Enter`, and submits or resets its containing form. Color comes from the shared shade-mixer palette so any element built on `ShadeMixerLitElement` shares the same `color` / `shade` system.

## Highlights

- Four visual variants: `solid` &middot; `outline` &middot; `ghost` &middot; `text`
- Form-associated via `ElementInternals` &mdash; `type="submit"` calls `form.requestSubmit()`, `type="reset"` calls `form.reset()`, and `.form` mirrors `HTMLButtonElement.form`
- The submitter of its form, like a native button: `name` / `value` and the `form*` attributes work, and `value` tells which button closed a dialog (see [The submitter](#the-submitter))
- Tab-selectable out of the box (`tabindex="0"`, set as soon as it is connected, so `focus()` and `autofocus` work before the first render); `disabled` removes it from the tab order and blocks click + keyboard activation
- Keyboard activation on `Space` / `Enter`, just like native `<button>`
- Submits or resets after all `click` listeners, so `preventDefault()` in any of them stops it (see [Activation](#activation))
- Implicit submission: `Enter` in a text field clicks the form's first submit button when it is a `<tp-button type="submit">`, and submits nothing while it is disabled
- Opens and closes a popover through `popovertarget`, like a native button (see [Popovers](#popovers))
- Announces `role="button"` and toggles `aria-disabled` automatically
- Link mode through `href`: a real `<a href>` wraps the content, so it navigates like any link (middle-click, open in new tab, status bar URL, `target` / `rel` / `download`) and looks like any `<tp-button>` (see [Links](#links))
- Toggle buttons through `pressed`: `aria-pressed` is announced through `ElementInternals`, with no ARIA attribute on the host
- Palette-driven color via `color` (`primary`, `secondary`, `success`, &hellip;) and `shade` (`0`&ndash;`1000`); `mixer` is auto-derived from `shade`
- Styled in the document &mdash; consumer CSS / Tailwind / design tokens apply to the host and its content directly. The content stays in the light DOM; the only thing in the shadow root is the anchor around the content's slot
- Icon + text out of the box: content is an inline flex row, centred vertically with a `0.5em` gap, so `<tp-button><tp-icon>add</tp-icon> Add</tp-button>` needs no extra classes
- Smooth focus, hover, and active transitions handled in pure CSS
- Touch-friendly: hover styles apply only where the pointer can hover (`@media (hover: hover)`), so nothing sticks after a tap; pressing shows the active color everywhere; the focus ring shows for keyboard focus only (`:focus-visible`); no tap highlight, double-tap zoom delay, or text selection on long press

## Layout

`<tp-button>` lays out its content as an inline flex row (`display: inline-flex; align-items: center; justify-content: center; gap: 0.5em`), so an icon next to text sits on the text's centre line instead of its baseline:

```html
<tp-button variant="outline"><tp-icon>person_add</tp-icon> Invite member</tp-button>
```

A button with only text looks the same as an inline block: same size, no extra spacing. The layout is declared in `@layer base`, so utility classes override it, e.g. `class="flex w-full"` for a full-width button or `class="gap-1 justify-start"` to change the spacing and alignment.

## Attributes

| Attribute  | Type / values                                                                                 | Default     | Description                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------- |
| `variant`  | `solid` \| `outline` \| `ghost` \| `text`                                                     | `solid`     | Visual treatment. `ghost` is `outline` without the border.                                   |
| `type`     | `button` \| `submit` \| `reset`                                                               | `button`    | Native button semantics. `submit` / `reset` act on the associated `<form>`.                  |
| `disabled` | boolean                                                                                       | `false`     | Removes the button from the tab order and blocks click/keyboard activation.                  |
| `pressed`  | `"true"` \| `"false"` (property `boolean \| null`)                                            | _(none)_    | Makes it a toggle button (`aria-pressed`). `pressed` / `pressed="true"` is pressed, `pressed="false"` not pressed, no attribute is not a toggle button. Reflected. |
| `name`     | string                                                                                        | _(none)_    | Submit only: name of the button's entry in the form data. Without it, `value` is not in the data. |
| `value`    | string                                                                                        | _(none)_    | Submit only: value of that entry, and `returnValue` of the dialog a `form[method=dialog]` closes. |
| `formaction` | URL                                                                                           | _(none)_    | Submit only: overrides the form's `action`.                                                  |
| `formenctype` | as `enctype` on `<form>`                                                                      | _(none)_    | Submit only: overrides the form's `enctype`.                                                 |
| `formmethod` | `get` \| `post` \| `dialog`                                                                   | _(none)_    | Submit only: overrides the form's `method`.                                                  |
| `formnovalidate` | boolean                                                                                       | `false`     | Submit only: submits without validating the form.                                            |
| `formtarget` | as `target` on `<form>`                                                                       | _(none)_    | Submit only: overrides the form's `target`.                                                  |
| `popovertarget` | id                                                                                       | _(none)_    | The popover it opens and closes (see [Popovers](#popovers)).                                 |
| `popovertargetaction` | `toggle` \| `show` \| `hide`                                                       | `toggle`    | What it does to that popover.                                                                |
| `href`     | URL                                                                                           | _(none)_    | Makes it a link to this URL (see [Links](#links)). Without it, it is a button.               |
| `target`   | `_blank` \| `_self` \| frame name \| &hellip;                                                 | _(none)_    | Link only: where to open `href`, as on `<a>`.                                                |
| `rel`      | link types                                                                                    | _(none)_    | Link only: e.g. `noopener`, `external`, as on `<a>`.                                         |
| `download` | file name (or empty)                                                                          | _(none)_    | Link only: downloads `href` instead of navigating, as on `<a>`.                              |
| `color`    | `contrast` \| `primary` \| `secondary` \| `tertiary` \| `quaternary` \| `success` \| `danger` \| `warning` \| `neutral` | `contrast`  | Palette token (inherited from `ShadeMixerLitElement`).                                       |
| `shade`    | `0`&ndash;`1000`                                                                              | `500`       | Lighten/darken the chosen color. `500` is the base; lower mixes white, higher mixes black.   |
| `mixer`    | `none` \| `black` \| `white`                                                                  | `none`      | Read-only output, derived from `shade`. Reflects which side of the palette is being mixed.   |

`color`, `shade`, and `mixer` are inherited from [`ShadeMixerLitElement`](../utils/shade-mixer-lit-element.ts).

## CSS custom properties

| Property                              | Default                                                                                                   | Description                                                                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `--tp-button-color`                   | `var(--tp-calc-element-color)`                                                                            | Background color for `solid`, foreground for the others.                                                                               |
| `--tp-button-contrast-color`          | `var(--tp-calc-contrast-color)`                                                                           | Text color used by `solid`.                                                                                                            |
| `--tp-button-active-mixer-color`      | `transparent` (`outline` / `ghost`)<br>`CanvasText` (`text`)<br>the inverse of `--tp-button-contrast-color` (`solid`)<br>`var(--tp-button-contrast-color)` (`solid` with `color="contrast"`) | Color blended into `--tp-button-color` to compute the hover/active color.                                                   |
| `--tp-button-active-mixer-percentage` | `10%` (`outline` / `ghost`)<br>`80%` (`solid` / `text`)                                                   | Amount of `--tp-button-color` retained in the mix. Lower values produce a stronger hover effect.                                       |
| `--tp-button-active-color`            | `color-mix(in oklab, var(--tp-button-color) var(--tp-button-active-mixer-percentage), var(--tp-button-active-mixer-color) calc(100% - var(--tp-button-active-mixer-percentage)))` | Final hover/active color. Override directly to bypass the mixer math entirely. |
| `--tp-button-disabled-mixer-color`      | `Canvas`                                                                                                | Color a disabled button fades into: the page color of the used `color-scheme`.                                                         |
| `--tp-button-disabled-mixer-percentage` | `65%` (`outline` / `ghost` / `text`)<br>`50%` (`solid`)                                                 | Amount of the button's color a disabled button keeps.                                                                                  |
| `--tp-button-disabled-color`            | `color-mix(in oklab, var(--tp-calc-element-color) var(--tp-button-disabled-mixer-percentage), var(--tp-button-disabled-mixer-color))` | Replaces `--tp-button-color` while `disabled`. Override directly for an exact disabled color. |

The element also inherits the full set of palette tokens from `ShadeMixerLitElement` (`--tp-color-primary`, `--tp-color-success`, &hellip;), which can be overridden globally to re-theme every shade-mixer element at once.

## Theming

`<tp-button>` is the first &mdash; and currently the only &mdash; Telperion element that participates in the shared **shade-mixer design system**. Theming is applied entirely with CSS custom properties, so a consumer can override them at `:root` (global theme), at any ancestor selector (scoped theme), or even inline on a specific button.

### Override the built-in palette

The shade-mixer mixin auto-injects the following defaults onto `:root`. Re-declare any of them at any level to retheme every shade-mixer-aware element underneath:

```css
:root {
  --tp-color-white: hsl(0 0% 100%);
  --tp-color-black: hsl(0 0% 0%);
  --tp-color-contrast: var(--tp-color-black);
  --tp-color-primary: hsl(220 90% 56%);
  --tp-color-secondary: hsl(340 82% 52%);
  --tp-color-tertiary: hsl(50 100% 50%);
  --tp-color-quaternary: hsl(120 100% 40%);
  --tp-color-success: hsl(140 70% 40%);
  --tp-color-danger: hsl(0 70% 50%);
  --tp-color-warning: hsl(45 100% 50%);
  --tp-color-neutral: color-mix(in oklab, var(--tp-color-white) 50%, var(--tp-color-black) 50%);

  /* Text color on each palette color, for engines that cannot compute it (Safari 17) */
  --tp-color-on-contrast: var(--tp-color-white);
  --tp-color-on-primary: var(--tp-color-black);
  --tp-color-on-secondary: var(--tp-color-black);
  --tp-color-on-tertiary: var(--tp-color-black);
  --tp-color-on-quaternary: var(--tp-color-black);
  --tp-color-on-success: var(--tp-color-black);
  --tp-color-on-danger: var(--tp-color-white);
  --tp-color-on-warning: var(--tp-color-black);
  --tp-color-on-neutral: var(--tp-color-black);
}
```

When you change a palette color, set its `--tp-color-on-*` token too if the text color should flip: newer engines compute it, Safari 17 reads the token.

Examples:

```css
/* Global rebrand */
:root {
  --tp-color-primary: hsl(280 80% 55%);
  --tp-color-success: hsl(160 70% 40%);
}

/* Dark-section theme: flip contrast and pick a different primary */
.dark-panel {
  --tp-color-contrast: var(--tp-color-white);
  --tp-color-primary: hsl(200 90% 60%);
}
```

The `shade` attribute (`0`&ndash;`1000`) automatically lightens or darkens the resolved color (`shade < 500` mixes `--tp-color-white`, `shade > 500` mixes `--tp-color-black`), so a single token expands into a full tonal range.

### Add custom color tokens

Need a brand color or status that isn&rsquo;t in the default palette? Add a single rule that supplies `--tp-element-color` for your chosen `color="…"` value &mdash; the shade mixer, hover/focus styles, and contrast color all derive from this one variable.

```css
tp-button[color="brand"] {
  --tp-element-color: hsl(265 75% 45%);
  --tp-element-on-color: var(--tp-color-white);
}

tp-button[color="info"] {
  --tp-element-color: hsl(200 85% 50%);
  --tp-element-on-color: var(--tp-color-black);
}
```

`--tp-element-on-color` is the text color for engines that cannot compute the contrast color (Safari 17); it defaults to `--tp-color-on-primary`.

Use it like any other color:

```html
<tp-button color="brand">Brand action</tp-button>
<tp-button color="info" variant="outline" shade="300">Hint</tp-button>
```

The same trick works scoped to a section &mdash; declare the rule inside any selector to keep custom names local:

```css
.checkout tp-button[color="paypal"] {
  --tp-element-color: hsl(214 80% 35%);
}
```

### Customize the hover / active color

Hover (on devices that can hover) and the pressed `:active` state (everywhere, including touch) use the same color, computed by mixing `--tp-button-color` with `--tp-button-active-mixer-color`, controlled by `--tp-button-active-mixer-percentage`. Defaults differ per variant:

| Variant            | `--tp-button-active-mixer-color` | `--tp-button-active-mixer-percentage` | Effect                        |
| ------------------ | -------------------------------- | ------------------------------------- | ----------------------------- |
| `outline` / `ghost`| `transparent`                    | `10%`                                 | Subtle tint of the base color |
| `text`             | `CanvasText`                     | `80%`                                 | Away from the page: slightly darker on a light page, slightly lighter on a dark one |
| `solid`            | the inverse of `--tp-button-contrast-color` | `80%`                      | Away from its text: slightly darker under white text, slightly lighter under black text |
| `solid` with `color="contrast"` | `var(--tp-button-contrast-color)` | `80%`                   | Slightly towards its text: the fill is already at the end of the scale |

So the hovered button keeps the contrast it has to keep. A `text` button follows the used [`color-scheme`](https://developer.mozilla.org/docs/Web/CSS/color-scheme): set `color-scheme: light dark` (or `dark`) on the page. A `solid` button does not depend on the page. Neither depends on the palette's `--tp-color-black` / `--tp-color-white`, so a dark theme that swaps those two (`$dark: swap-ends` of `@telperion/palette`) does not turn the hover around. Browsers without relative colors (e.g. Safari 17) mix a `solid` button with black in a light scheme and with white in a dark one.

Override either variable to tune the hover effect without touching the rest of the cascade:

```css
/* Stronger tint on outline buttons */
tp-button[variant="outline"] {
  --tp-button-active-mixer-percentage: 25%;
}

/* Always lighten, e.g. on a dark panel of a light page (or set `color-scheme: dark` on the panel) */
.dark-panel tp-button[variant="text"] {
  --tp-button-active-mixer-color: var(--tp-color-white);
  --tp-button-active-mixer-percentage: 85%;
}
```

If the mixer math doesn't fit your design, override the final `--tp-button-active-color` directly:

```css
tp-button[color="brand"] {
  --tp-button-active-color: hsl(265 75% 35%); /* exact hover color */
}
```

### Disabled color

A disabled button fades into the page: its color is mixed with `--tp-button-disabled-mixer-color` (`Canvas`, the page color of the used `color-scheme`), keeping `--tp-button-disabled-mixer-percentage` of it. `outline`, `ghost` and `text` buttons keep `65%`, so the text of a button in the default `contrast` color stays well above WCAG AA (about 11:1 on a white page); a `solid` button keeps `50%` of its fill and fades its text by half.

WCAG does not require contrast for disabled controls, but tools such as axe cannot tell a `<tp-button disabled>` is disabled and check it anyway. A palette color that only just reaches AA at full strength (such as the default `primary` or `danger`, about 4.6:1 and 4.9:1 on white) falls below it at any fade; keep more of it where that matters:

```css
/* Fade less on a tinted page */
.panel tp-button[disabled] {
  --tp-button-disabled-mixer-color: var(--panel-background);
  --tp-button-disabled-mixer-percentage: 80%;
}

/* An exact disabled color */
tp-button[color="danger"][disabled] {
  --tp-button-disabled-color: hsl(0 30% 45%);
}
```

## Activation

A press does what it does on a native button, in the same order:

- The form is submitted or reset after **every** `click` listener has run, on the button, its content and its ancestors. `event.preventDefault()` in any of them stops it, and what they change counts: a listener that sets `disabled`, changes `type` or removes the button prevents the submission.
- `Enter` clicks when it is pressed, `Space` when it is released: once however long it is held, and not at all when the button loses the focus first. `preventDefault()` on the `keydown` (or the `keyup` of `Space`) prevents the click.
- Inside a `<fieldset disabled>` the button is disabled as with its own `disabled` attribute: look, tab order, `aria-disabled` and activation. The `disabled` property stays `false`. A link (`href`) is not affected, like `<a>`.

The submission is part of the same task as the `click` (after `button.click()` returns it has happened). Only when a listener calls `stopPropagation()` it follows in a task of its own right after. A `click` listener that stops the event in the *capture* phase, above the button, keeps it from the button altogether, and nothing is submitted.

In a test, send `keydown` **and** `keyup` for `Space`.

## Form participation

`<tp-button>` is a form-associated custom element (`static formAssociated = true`). Place it inside a `<form>` and the relevant `type` triggers the same behaviour as a native button:

```html
<form>
  <input name="email" type="email" required />

  <tp-button type="submit" color="primary">Subscribe</tp-button>
  <tp-button type="reset" variant="outline">Reset</tp-button>
</form>
```

The associated form is also reachable in JS:

```ts
const button = document.querySelector("tp-button");
console.log(button.form); // -> <form> | null
```

### The submitter

A `<tp-button type="submit">` is the submitter of the form it submits, as a native `<button type="submit">` is, however it was pressed (click, `Space`, `Enter`, or `Enter` in a text field):

```html
<tp-dialog label="Delete item">
  <form method="dialog">
    <p>Delete this item?</p>
    <tp-button type="submit" value="keep" variant="outline">Keep</tp-button>
    <tp-button type="submit" value="delete" color="danger">Delete</tp-button>
  </form>
</tp-dialog>
```

- `value` is the `returnValue` of the dialog that a `method="dialog"` form closes (a native `<dialog>` or [`<tp-dialog>`](../dialog/README.md)). Without a `value` attribute the dialog keeps its `returnValue`.
- With a `name`, `name` and `value` are in the submitted data, for the pressed button only.
- `formaction`, `formenctype`, `formmethod`, `formnovalidate` and `formtarget` override the form's own attributes. The properties (`formAction`, …) hold the attribute as written, `null` without it; they do not resolve URLs or fill in defaults as those of `HTMLButtonElement` do.

The browser accepts only a native submit button as a submitter, so `event.submitter` is not the `<tp-button>` itself but a hidden native `<button>` with the same attributes. It is the `<tp-button>`'s next sibling while the form is submitted, and it is gone when the click returns, also after a cancelled `submit` event or a failed validation. That means:

- Tell buttons apart with `event.submitter.value` or `.name`, not by comparing `event.submitter` with the element. An `id`, class or `data-*` attribute is not copied.
- Build `new FormData(form, event.submitter)` in the `submit` listener itself, before any `await`: afterwards the submitter is no longer in the form, and the constructor throws. Its `value` and `name` can be read at any time.
- A `MutationObserver` on the form's children sees one node added and removed.

### Implicit submission (`Enter` in a field)

Browsers only treat native `<button>` / `<input type="submit">` elements as a form's default button, so on its own a form whose only submit control is a custom element either submits without asking the button (one text field, even while the button is disabled) or ignores `Enter` (two or more text fields). `<tp-button type="submit">` takes the default button's role itself, following the [HTML spec](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#implicit-submission):

- `Enter` in a text field of the form clicks the form's **first submit button in tree order** (native or `<tp-button>`) when that is a `<tp-button>`. Later submit buttons do nothing.
- If that button is `disabled`, nothing is submitted.
- Text fields are the inputs the spec lists as blocking implicit submission: `text`, `search`, `url`, `tel`, `email`, `password`, `date`, `month`, `week`, `time`, `datetime-local` and `number` (the same types Chrome and Firefox submit on). `Enter` in a `<textarea>`, a checkbox, a select, … is left alone.
- `Enter` during IME composition, or after another handler called `preventDefault()`, is left alone.
- If the form's first submit button is a native one, the browser handles it as usual.
- `Enter` on the `<tp-button>` itself keeps its normal activation.

The button listens for `keydown` on its form owner only while it is connected and `type="submit"`, and follows it when it moves to another form (also through the `form` attribute). Fields outside the `<form>` element that join it through `form="…"` are not covered, because their key events do not reach the form. To keep `Enter` from submitting in one field, call `event.preventDefault()` in its `keydown` handler.

The behaviour comes from `ImplicitSubmissionController` (exported from `@telperion/elements/button`), a Lit reactive controller that other form-associated custom buttons can reuse.

## Popovers

`popovertarget` makes the button the invoker of a popover, as on a native `<button>`: any element with a `popover` attribute, or a [`<tp-popover>`](../popover/README.md):

```html
<tp-button id="menu-button" popovertarget="menu">Menu</tp-button>
<tp-popover id="menu" target="#menu-button" trigger="manual">…</tp-popover>
```

- `popovertargetaction` is `toggle` (the default), `show` or `hide`. An action that is already done does nothing.
- `aria-expanded` is announced through `ElementInternals` and follows the popover, whatever opens or closes it.
- The button is the popover's `source`: the popover is anchored to it by default, returns the focus to it, and one opened from inside another popover keeps that one open. Browsers without the `source` option open and close the popover without these.
- Put the popover right after the button in the document. Browsers move `Tab` from a native button into its open popover wherever that is, but not from an element with a shadow root. `focus-on-open` on a `<tp-popover>` is the other way to get the focus in.
- `popoverTargetElement` takes the popover itself, for one without an id or outside the button's shadow root.
- It happens after all `click` listeners, and `preventDefault()` stops it (see [Activation](#activation)).
- With `type="submit"` or `type="reset"` and a form, the button acts on the form only. `popovertarget` does not apply to a link.
- With `<tp-popover>` set `trigger="manual"` when the button is also its `target`: its default `trigger="click"` would toggle it a second time.

Unlike a native button it does not set `aria-details`, and `command` / `commandfor` are not supported.

## Links

With `href`, `<tp-button>` is a link that looks like a button. Use it for navigation that must be a real link, e.g. a sign-in button whose same-origin URL redirects to another site:

```html
<tp-button href="/sign-in/example/start" variant="outline" color="secondary">
  <tp-icon>login</tp-icon> Continue with Example
</tp-button>
```

- The content is wrapped in an `<a href>` in the element's shadow root. That anchor is what takes the focus and what assistive technology sees (role `link`, named by the content); the host has no role and no `tabindex`.
- The anchor covers the whole button, padding and border included, so a click anywhere on it is a click on the link. Clicks, `Enter`, middle-click, modifier-clicks, the context menu's "open in new tab", the status bar URL, `target`, `rel` and `download` are the browser's own link behaviour.
- No script navigates and no form is submitted, so it works under a strict CSP (`script-src 'self'; form-action 'self'`), also for a URL that redirects to another origin (`form-action` would block that redirect after a form submission).
- `variant`, `color`, `shade`, the hover, active and focus styles and `disabled` look the same as on a button. Style it with the same selectors (`tp-button[variant="outline"]`, utility classes on the host); `tp-button[href]` selects links only, and `::part(link)` reaches the anchor.
- `disabled`: the anchor loses its `href`, so it is not focusable and does not navigate, and it is announced as a disabled link (`role="link"`, `aria-disabled="true"`).
- `type` does not apply: a link neither submits nor resets its form and is never the form's default button for implicit submission, whatever its `type`. The element stays form-associated (it is listed in `form.elements`, as the tag cannot change that), but it does nothing to the form. `pressed` does not apply either (links have no pressed state).
- Set and remove `href` at any time: the element switches between button and link.
- As on any link, WebKit (Safari) skips links when tabbing unless "Press Tab to highlight each item" is on.

## Accessibility

- The element exposes `role="button"` through `ElementInternals`; with `href` it is a link instead, through a real `<a href>` (see [Links](#links)).
- Disabled buttons set `aria-disabled="true"` and receive `tabindex="-1"`, so screen readers and keyboard users skip them.
- Activation via `Space` and `Enter` matches native button behaviour and dispatches a regular `click` event (see [Activation](#activation)).
- `pressed` makes it a toggle button: `aria-pressed` comes through `ElementInternals` (`true` / `false`, none while `pressed` is `null`). The button does not flip it; set it from your state, e.g. on `click` (see [Toggle buttons](#toggle-buttons)).
- `Enter` in a text field submits the form through its first submit button, as with native buttons (see [Implicit submission](#implicit-submission-enter-in-a-field)).

### Toggle buttons

```html
<tp-button variant="outline" pressed="false">Bold</tp-button>

<script type="module">
  const bold = document.querySelector("tp-button");
  bold.addEventListener("click", () => (bold.pressed = !bold.pressed));
</script>
```

Style the pressed state with the reflected attribute: `tp-button[pressed="true"] { … }`.

Do not put `aria-pressed` on the host: use `pressed`. The host has no `role` attribute (see below), so
tools that read attributes report `aria-pressed` there as not allowed (axe: `aria-allowed-attr`).

### Testing tools and `ElementInternals`

The role and the states (`role="button"`, `aria-disabled`, `aria-pressed`) live in
`ElementInternals`, not in attributes. Browsers expose them to assistive technology, but checkers
that read attributes, such as axe-core, do not see them: to axe a `<tp-button>` is an element
without a role. With `pressed` there is no ARIA attribute on the host that axe could flag, and the
button is still a button in the accessibility tree.

`<tp-button>` does **not** reflect `role` as an attribute, on purpose: a host `role` attribute would
be a sprouted attribute (the element changing its consumer's markup, which shows up in framework
hydration and DOM diffs), and an author `role` attribute overrides the `ElementInternals` default,
so the element could no longer tell your own `role` from its own. Add `role="button"` yourself only
when a tool must see it; it does no harm, as the role is the same.


### JS / TS

```ts
import "@telperion/elements/button";
```

### HTML

```html
<!-- Default solid primary button -->
<tp-button>Click me</tp-button>

<!-- Outline + success palette -->
<tp-button variant="outline" color="success">Save</tp-button>

<!-- Ghost: same as outline without the border -->
<tp-button variant="ghost" color="primary">Cancel</tp-button>

<!-- Text variant in danger color -->
<tp-button variant="text" color="danger">Delete</tp-button>

<!-- Lightened (shade < 500) -->
<tp-button color="primary" shade="200">Subtle</tp-button>

<!-- Darkened (shade > 500) -->
<tp-button color="primary" shade="800">Bold</tp-button>

<!-- Disabled: not focusable, click/keyboard blocked -->
<tp-button disabled>Unavailable</tp-button>

<!-- Form submission -->
<form>
  <input name="q" />
  <tp-button type="submit">Search</tp-button>
</form>

<!-- Link that looks like a button -->
<tp-button href="/docs" variant="outline">Read the docs</tp-button>
```

## Browser support

Supported from Safari / iOS 17 and Chrome 114 (Firefox 125). The shade-mixer colors are written in layers: the base works in all of these, and newer CSS takes over where the engine has it.

| Step     | Base (every supported engine)                         | Where supported                                                                 |
| -------- | ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| Shade    | `--tp-shade`, written on the host from `shade`        | `attr(shade type(<number>))`                                                    |
| Mixer    | `[mixer="black"]` / `[mixer="white"]` selectors       | &mdash;                                                                         |
| Contrast | The palette's `--tp-color-on-*` token (fixed per color) | Computed from the luminance with relative color syntax (Safari 18+, Chrome 119+); `contrast-color()` |

Only the contrast color differs between the layers: in an engine without relative color syntax (Safari 17) it comes from `--tp-color-on-<color>` (or `--tp-element-on-color` for a custom token) and does not follow `shade`.
