# `<tp-button>`

Framework-agnostic, form-associated button web component built with [Lit](https://lit.dev/). Behaves like the native `<button>` element &mdash; tab-selectable, activates on `Space` / `Enter`, and submits or resets its containing form. Color comes from the shared shade-mixer palette so any element built on `ShadeMixerLitElement` shares the same `color` / `shade` system.

## Highlights

- Four visual variants: `solid` &middot; `outline` &middot; `ghost` &middot; `text`
- Form-associated via `ElementInternals` &mdash; `type="submit"` calls `form.requestSubmit()`, `type="reset"` calls `form.reset()`, and `.form` mirrors `HTMLButtonElement.form`
- Tab-selectable out of the box (`tabindex="0"`); `disabled` removes it from the tab order and blocks click + keyboard activation
- Keyboard activation on `Space` / `Enter`, just like native `<button>`
- Implicit submission: `Enter` in a text field clicks the form's first submit button when it is a `<tp-button type="submit">`, and submits nothing while it is disabled
- Announces `role="button"` and toggles `aria-disabled` automatically
- Toggle buttons through `pressed`: `aria-pressed` is announced through `ElementInternals`, with no ARIA attribute on the host
- Palette-driven color via `color` (`primary`, `secondary`, `success`, &hellip;) and `shade` (`0`&ndash;`1000`); `mixer` is auto-derived from `shade`
- Light-DOM rendering &mdash; consumer CSS / Tailwind / design tokens apply directly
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
| `color`    | `contrast` \| `primary` \| `secondary` \| `tertiary` \| `quaternary` \| `success` \| `danger` \| `warning` \| `neutral` | `contrast`  | Palette token (inherited from `ShadeMixerLitElement`).                                       |
| `shade`    | `0`&ndash;`1000`                                                                              | `500`       | Lighten/darken the chosen color. `500` is the base; lower mixes white, higher mixes black.   |
| `mixer`    | `none` \| `black` \| `white`                                                                  | `none`      | Read-only output, derived from `shade`. Reflects which side of the palette is being mixed.   |

`color`, `shade`, and `mixer` are inherited from [`ShadeMixerLitElement`](../utils/shade-mixer-lit-element.ts).

## CSS custom properties

| Property                              | Default                                                                                                   | Description                                                                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `--tp-button-color`                   | `var(--tp-calc-element-color)`                                                                            | Background color for `solid`, foreground for the others.                                                                               |
| `--tp-button-contrast-color`          | `var(--tp-calc-contrast-color)`                                                                           | Text color used by `solid`.                                                                                                            |
| `--tp-button-active-mixer-color`      | `transparent` (`outline` / `ghost`)<br>`light-dark(var(--tp-color-black), var(--tp-color-white))` (`solid` / `text`) | Color blended into `--tp-button-color` to compute the hover/active color.                                                   |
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
| `solid` / `text`   | `light-dark(var(--tp-color-black), var(--tp-color-white))` | `80%`       | Slightly darker on a light page, slightly lighter on a dark one |

The `solid` / `text` mixer follows the used [`color-scheme`](https://developer.mozilla.org/docs/Web/CSS/color-scheme): set `color-scheme: light dark` (or `dark`) on the page and a hovered button moves away from the page's color, so the text on a solid button keeps its contrast in both schemes. Without a `color-scheme` the page is light and the mixer is black, as before. Browsers without `light-dark()` (Safari before 17.5) always mix with black.

Override either variable to tune the hover effect without touching the rest of the cascade:

```css
/* Stronger tint on outline buttons */
tp-button[variant="outline"] {
  --tp-button-active-mixer-percentage: 25%;
}

/* Always lighten, e.g. on a dark panel of a light page */
.dark-panel tp-button[variant="solid"] {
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

## Accessibility

- The element exposes `role="button"` through `ElementInternals`.
- Disabled buttons set `aria-disabled="true"` and receive `tabindex="-1"`, so screen readers and keyboard users skip them.
- Activation via `Space` and `Enter` matches native button behaviour and dispatches a regular `click` event.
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
```

## Browser support

Supported from Safari / iOS 17 and Chrome 114 (Firefox 125). The shade-mixer colors are written in layers: the base works in all of these, and newer CSS takes over where the engine has it.

| Step     | Base (every supported engine)                         | Where supported                                                                 |
| -------- | ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| Shade    | `--tp-shade`, written on the host from `shade`        | `attr(shade type(<number>))`                                                    |
| Mixer    | `[mixer="black"]` / `[mixer="white"]` selectors       | &mdash;                                                                         |
| Contrast | The palette's `--tp-color-on-*` token (fixed per color) | Computed from the luminance with relative color syntax (Safari 18+, Chrome 119+); `contrast-color()` |

Only the contrast color differs between the layers: in an engine without relative color syntax (Safari 17) it comes from `--tp-color-on-<color>` (or `--tp-element-on-color` for a custom token) and does not follow `shade`.
