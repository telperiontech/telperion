# @telperion/palette

[![npm version](https://badge.fury.io/js/%40telperion%2Fpalette.svg)](https://badge.fury.io/js/%40telperion%2Fpalette)
[![npm downloads](https://img.shields.io/npm/dm/@telperion/palette.svg)](https://www.npmjs.com/package/@telperion/palette)

The colour palette of a design system as CSS custom properties: every base colour with its shades mixed in
OKLab, a readable text colour on each, a neutral scale, and semantic colours for light and dark. Written by a
Sass mixin, and computed again in TypeScript from the same config, so a test can check that every text colour
stays readable on its background without a browser.

The default names are the `--tp-color-*` properties [`@telperion/elements`](https://www.npmjs.com/package/@telperion/elements)
reads, so one `@include` themes its buttons, selects and the rest.

## Installation

```bash
npm install @telperion/palette
npm install -D sass   # Dart Sass 1.79 or later
```

## Sass

```scss
@use 'pkg:@telperion/palette/palette' as palette;

:root {
  color-scheme: light dark;

  @include palette.palette(
    (primary: #1f5aa6, secondary: #1f9ea6, success: #198038, warning: #f1c21b, danger: #da1e28),
    $black: #111111,
    $white: #ffffff
  );

  @include palette.schemes((
    text: (black, neutral-40),
    background: (neutral-40, neutral-910),
    accent: (primary-500, primary-300),
  ));
}
```

`pkg:` URLs need Sass's Node package importer (`new NodePackageImporter()` in the JS API, `--pkg-importer=node`
on the command line). Without it, add `node_modules` to Sass's load paths and `@use '@telperion/palette'`
(the package's `_index.scss`).

### `palette($colors, $black, $white, $prefix, $step, $mode, $dark)`

| Parameter | Default      | Description |
| --------- | ------------ | ----------- |
| `$colors` |              | The base colours by name, e.g. `(primary: #1f5aa6)`. |
| `$black`  | `#000000`    | The dark end of every scale. |
| `$white`  | `#ffffff`    | The light end of every scale. |
| `$prefix` | `'tp-color'` | The custom properties' prefix. |
| `$step`   | `10`         | The distance between two shades: `10` gives 10, 20, … 990; `1` gives 1 … 999. |
| `$mode`   | `static`     | `static`: Sass mixes every shade, the CSS holds plain colours. `runtime`: each shade is a `color-mix()` of the custom properties, so overriding `--tp-color-primary` at runtime moves its shades. |
| `$dark`   | `null`       | `swap-ends`: a dark theme that swaps the ends, so every shade flips with `color-scheme` (needs `$mode: runtime`); see [A dark theme that swaps the ends](#a-dark-theme-that-swaps-the-ends). |

It writes, on the rule it is included in:

| Property | Value |
| -------- | ----- |
| `--tp-color-black`, `--tp-color-white` | `$black`, `$white` |
| `--tp-color-<name>` and `--tp-color-<name>-500` | the colour |
| `--tp-color-<name>-<shade>` | below 500 mixed with white, above it with black, in OKLab (`300` is 60% colour, 40% white) |
| `--tp-color-neutral-<shade>`, `--tp-color-neutral` | white (0) to black (1000); `neutral` is 500 |
| `--tp-color-contrast` | black |
| `--tp-contrast-*` | the ends as numbers, for the text colours of `@telperion/elements`; with the default `$prefix` only (see [`contrast-ends`](#contrast-endsblack-white)) |

The `-500` is the colour itself, not a `var()` back to `--tp-color-<name>`: a semantic colour that points at a
500 would otherwise make a cycle, and the browser drops every property in one. In `runtime` mode it is the
`var()`, so the colour can be overridden. It names no text
colours: those are [computed from the background](#text-colours).

Static mixing keeps the CSS free of a `color-mix()` per shade (some tools add an `@supports` fallback for each);
runtime mode suits Tailwind's `@theme`, which writes only the variables the app uses.

> **Runtime mode and `@theme static`.** Do not put a runtime palette in Tailwind's `@theme static`. `static`
> writes every theme variable, used or not, and Tailwind adds an `@supports` fallback for each `color-mix()`:
> with the default `$step: 10` that is about a hundred blocks per colour, and it made one app's CSS about
> 170 kB larger. Use plain `@theme`, which writes only the shades the app uses, or `$mode: static` where every
> variable has to be in the CSS.

### A dark theme that swaps the ends

With `$dark: swap-ends` the ends become `light-dark()` pairs, and the whole palette flips with the element's
`color-scheme`:

```scss
:root {
  color-scheme: light dark;

  @include palette.palette($colors, $black: #1a1a1a, $white: #ffffff, $mode: runtime, $dark: swap-ends);
}

.corner {
  color-scheme: light; /* stays light in the dark theme */
}
```

| Property | Value |
| -------- | ----- |
| `--tp-color-black` | `light-dark(#1a1a1a, #ffffff)` |
| `--tp-color-white` | `light-dark(#ffffff, #1a1a1a)` |

Every shade is a `color-mix()` of a colour and an end (that is why it needs `$mode: runtime`), so under
`color-scheme: dark` tints (`-50`) turn dark, deep shades (`-700`) light, and the neutral scale runs from black
to white: `bg-white text-black` is a light page in light and a dark one in dark, and a higher shade is always
nearer the text. The base colours (`-500`) stay. A custom property is resolved where
it is used, so an element with `color-scheme: light` keeps the light palette inside a dark page (and the other
way round). No semantic colours are needed: pick shades that read in both, and check them with `ThemePalette`
and `dark: 'swap-ends'` (below).

### Text colours

The text colour on a background is not a token: the browser computes it, the palette's black or white,
whichever contrasts more. So it follows an override, a shade, a `hover:` and a `light-dark()` that flips. It picks
like `contrast-color()`, which only gives pure black or white, and uses relative colour syntax: Safari 17,
Chrome 119, Firefox 128.

#### Tailwind: `text-auto`

Include `tailwind-auto-text()` at the top level of the stylesheet Tailwind compiles:

```scss
@theme {
  @include palette.palette($colors, $black, $white, $prefix: 'color', $mode: runtime, $dark: swap-ends);
}

@include palette.tailwind-auto-text($black, $white);
```

```html
<span class="bg-primary-700 text-auto">…</span>
<button class="bg-primary hover:bg-warning text-auto">…</button>
<div class="bg-danger"><p class="text-auto">On the danger colour of its parent</p></div>
```

- `bg-<colour>` keeps what it does and also sets `--tp-surface`, the colour `text-auto` reads: that of the element
  itself, or of its nearest ancestor with one. Without any, the text colour is inherited.
- A see-through background (`bg-primary/20`) sets none, since what shows through it is not known: `text-auto` keeps
  the colour for the background behind. Where the tint is strong, choose the text yourself.
- A background set in your own CSS has to name its colour too: `--tp-surface: var(--color-primary)`.
- For an icon, `fill-current` or `stroke-current` next to `text-auto`.

#### Long text: `tailwind-prose($links, $prefix)`

The `prose` class of [`@tailwindcss/typography`](https://github.com/tailwindlabs/tailwindcss-typography) styles running
text that is plain HTML, such as a docs page or rendered Markdown. This mixin gives it the palette's colours. Install the
plugin, and include the mixin at the top level of the stylesheet Tailwind compiles:

```scss
@plugin '@tailwindcss/typography';

@theme {
  @include palette.palette($colors, $black, $white, $prefix: 'color', $mode: runtime, $dark: swap-ends);
}

@include palette.tailwind-prose($links: primary-700);
```

```html
<article class="prose">…</article>
```

- `$links` is the palette token of links, `primary-700` by default; everything else takes black and the neutral shades.
- With `$dark: swap-ends` the text follows the colour scheme. Leave out `prose-invert` and the plugin's gray themes
  (`prose-slate`): they replace the palette's colours with grays.
- Inline code gets a tint instead of the backticks the plugin writes around it.
- A table wider than the text scrolls on its own, without a wrapper; a narrow one is as wide as its content.
- `prose-lg`, `prose-a:…` and `not-prose` work as the plugin documents them.
- To change one colour, set the plugin's variable on the element: `[--tw-prose-body:var(--color-black)]` or your own CSS.

#### Without Tailwind: `auto-text($background, $black, $white)`

```scss
.badge {
  background: var(--tp-color-primary-700);
  color: palette.auto-text('var(--tp-color-primary-700)', $black, $white);
}
```

`$background` is any CSS colour; `$black` and `$white` are the palette's own, as given to `palette()`.

#### From `on-` colours

Earlier versions wrote `--tp-color-on-<name>`. It is gone, and `@telperion/elements` does not need it:

| Before | Now |
| ------ | --- |
| `bg-primary text-on-primary` | `bg-primary text-auto` |
| `color: var(--color-on-primary)` | `color: #{palette.auto-text('var(--color-primary)', $black, $white)}` |
| `palette.on(…)` in Sass | `palette.readable(…)` |
| `themePalette.on(color)` | `themePalette.readable(color)` |
| `{ text: "on-primary", background: "primary" }` | `{ text: "auto", background: "primary" }` |

### `inline-shades($colors, $prefix, $step)`

A shade such as `--color-primary-700` is mixed on `:root`, and its descendants inherit the finished colour. So a
`--color-primary` overridden further down moves `bg-primary`, but not `bg-primary-700`. This mixes the shades where
they are used instead, in Tailwind's `@theme inline`:

```scss
@theme inline {
  @include palette.inline-shades($colors, $prefix: 'color');
}
```

```html
<!-- Every primary shade in here is a shade of yellow, with its text to match -->
<section style="--color-primary: #f1c21b">
  <span class="bg-primary-700 text-auto">…</span>
</section>
```

- Each class holds its own `color-mix()`, so the CSS is a little longer.
- Tailwind writes `--color-primary-700` only for the CSS it compiles that reads it, no longer because a class uses
  it. Styles it does not see (a component's own stylesheet) need the variable from elsewhere, and where they read
  it, it still has the colour of `:root`.
- Overriding `--color-primary-700` itself no longer moves the classes: override the base colour.

### `contrast-ends($black, $white)`

`@telperion/elements` computes its text colours the same way, and picks between pure black and white unless it
knows the palette's ends. `palette()` tells it with the default `$prefix`. With another one, add it yourself:

```scss
:root {
  @include palette.contrast-ends($black, $white);
}
```

The better of two ends is not always enough: on a mid tone, with a soft black, both can be below AA (4.5). Check
the pairs you use with `problems()` below.

### `schemes($pairs, $prefix)`

Semantic colours for light and dark: `--tp-color-<name>: light-dark(var(--tp-color-<light>), var(--tp-color-<dark>))`.
Each pair names two palette tokens. `light-dark()` follows the element's `color-scheme`, so set
`color-scheme: light dark` (or one of them) where the palette is used.

### Functions

`palette.mix-oklab($first, $second, $weight)` mixes as `color-mix(in oklab, …)`, rounded to 8-bit sRGB.
`palette.contrast($first, $second)` is the WCAG 2 contrast ratio, `palette.luminance($color)` the relative
luminance, and `palette.readable($color, $black, $white)` the readable one of the two, computed when Sass compiles.

## TypeScript

`ThemePalette` computes the same colours from the same config. Give it the config by hand, or read it from the
stylesheet with [`PaletteSass`](#one-config-read-it-from-the-stylesheet), so the colours are written once.

```typescript
import { ThemePalette, WCAG_CONTRAST } from "@telperion/palette";

const palette = new ThemePalette({
  colors: { primary: "#1f5aa6", danger: "#da1e28" },
  black: "#111111",
  white: "#ffffff",
  schemes: { text: ["black", "neutral-40"], background: ["neutral-40", "neutral-910"], accent: ["primary-500", "primary-300"] },
});

palette.color("primary-300"); // "#789bcc"
palette.readable("#1f5aa6"); // "#ffffff"
palette.color("text", "dark"); // "#f4f4f4"

it("keeps every text colour readable", () => {
  expect(palette.problems([
    { text: "text", background: "background", minimum: WCAG_CONTRAST.AAA },
    { text: "accent", background: "background" },
    { text: "auto", background: "primary" }, // the colour `text-auto` computes
  ])).toEqual([]);
});
```

| Member | Description |
| ------ | ----------- |
| `color(token, scheme?)` | The `#rrggbb` of a token: `primary`, `primary-300`, `neutral-40`, `black`, `white`, `contrast` or a semantic colour (its `light` token by default). Throws a `RangeError` for a token the palette has not. |
| `readable(color)` | The readable text colour on a hex colour: the palette's black or white. |
| `contrast(text, background, scheme?)` | The WCAG 2 contrast ratio of two tokens. `text` may be `auto`: the readable end on that background. |
| `problems(pairs, schemes?)` | The pairs below their `minimum` (default `WCAG_CONTRAST.AA`, 4.5) in each scheme (default both), with their ratio: empty when all are readable. |
| `ends(scheme?)` | The ends in a scheme, `{ black, white }`: swapped in `dark` with `dark: 'swap-ends'`. |
| `black`, `white`, `names` | The ends (of the light scheme), and the base colour names. |

#### Checking a dark theme that swaps the ends

Give the config `dark: "swap-ends"`, as the Sass `$dark: swap-ends`, and every token is computed from the
swapped ends in the `dark` scheme: `problems()` checks each pair with the light theme's shades and again with
the dark theme's.

```typescript
const palette = new ThemePalette({ colors: { secondary: "#1f9ea6" }, black: "#1a1a1a", dark: "swap-ends" });

palette.color("white", "dark"); // "#1a1a1a"
palette.color("secondary-700", "dark"); // a light teal: 60% secondary, 40% #ffffff

it("keeps every text shade readable in light and in dark", () => {
  expect(palette.problems([
    { text: "neutral-600", background: "white" },
    { text: "secondary-700", background: "white" },
  ])).toEqual([]);
});
```

The base colours are the same in both schemes, as the CSS writes them.

### One config: read it from the stylesheet

`PaletteSass` (`@telperion/palette/palette-sass`, Node only, needs `sass` 1.79+) reads the config from the
stylesheet itself, so the colours are written once, in Sass, and the spec checks exactly those. Keep the config in
the variables the mixins take, `$colors`, `$black`, `$white`, `$schemes` and `$dark` (`swap-ends`), at the top
level of the stylesheet:

```scss
// src/theme/theme.scss
@use 'pkg:@telperion/palette/palette' as palette;

$colors: (primary: #1f5aa6, danger: #da1e28);
$black: #111111;
$white: #ffffff;
$schemes: (text: (black, neutral-40), background: (neutral-40, neutral-910), accent: (primary-500, primary-300));

:root {
  color-scheme: light dark;

  @include palette.palette($colors, $black, $white);
  @include palette.schemes($schemes);
}
```

```typescript
import { PaletteSass } from "@telperion/palette/palette-sass";

const palette = PaletteSass.palette("src/theme/theme.scss"); // a ThemePalette

it("keeps every text colour readable", () => {
  expect(palette.problems([{ text: "accent", background: "background" }])).toEqual([]);
});
```

- The stylesheet is compiled as a Sass module and its variables are read: anything else in it, CSS included, is
  ignored. Colours come back as `#rrggbb` whatever their spelling (`red`, `rgb(10 20 30)`, `#111`); tokens as
  written (`black`, `neutral-40`).
- `PaletteSass.config(file)` gives the `PaletteConfig`, `PaletteSass.palette(file)` the `ThemePalette`. `file` is a
  path (relative to the working directory) or a file URL (`new URL("./theme.scss", import.meta.url)`).
- `pkg:` URLs resolve as Node does. Pass `{ loadPaths }` or your own `{ importers }` as the second argument for
  other `@use` URLs.
- No `$colors` map throws a `TypeError`; without `$black`, `$white`, `$schemes` or `$dark` the defaults apply.

`WCAG_CONTRAST` and `contrastRatio` come from [`@telperion/js-utils/color`](https://www.npmjs.com/package/@telperion/js-utils),
as does `mixOklab`, which mixes two colours as the browser does.

## The `--tp-color-*` contract

`@telperion/elements` reads `--tp-color-<name>` for the names in `TP_COLOR_NAMES`
(`primary`, `secondary`, `tertiary`, `quaternary`, `success`, `warning`, `danger`), plus `--tp-color-black`,
`--tp-color-white`, `--tp-color-neutral`, `--tp-color-contrast` and the ends of its text colours, `--tp-contrast-*`.
They compute the text colour on what they paint. Give `palette()` colours with these
names and the default prefix, and the elements follow the palette.

## License

MIT
