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
| `--tp-color-on-<name>` | `$black` or `$white`, whichever has the higher WCAG contrast on the colour |
| `--tp-color-neutral-<shade>`, `--tp-color-neutral` | white (0) to black (1000); `neutral` is 500 |
| `--tp-color-on-neutral`, `--tp-color-contrast`, `--tp-color-on-contrast` | the text colour on the neutral, black, and white on it |

The `-500` is the colour itself, not a `var()` back to `--tp-color-<name>`: a semantic colour that points at a
500 would otherwise make a cycle, and the browser drops every property in one. In `runtime` mode it is the
`var()`, so the colour can be overridden. The `on-` colours are computed when Sass compiles, in both modes.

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
nearer the text. The base colours (`-500`) and their `on-` colours stay. A custom property is resolved where
it is used, so an element with `color-scheme: light` keeps the light palette inside a dark page (and the other
way round). No semantic colours are needed: pick shades that read in both, and check them with `ThemePalette`
and `dark: 'swap-ends'` (below).

### `schemes($pairs, $prefix)`

Semantic colours for light and dark: `--tp-color-<name>: light-dark(var(--tp-color-<light>), var(--tp-color-<dark>))`.
Each pair names two palette tokens. `light-dark()` follows the element's `color-scheme`, so set
`color-scheme: light dark` (or one of them) where the palette is used.

### Functions

`palette.mix-oklab($first, $second, $weight)` mixes as `color-mix(in oklab, …)`, rounded to 8-bit sRGB.
`palette.contrast($first, $second)` is the WCAG 2 contrast ratio, `palette.luminance($color)` the relative
luminance, and `palette.on($color, $black, $white)` the readable one of the two.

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
palette.color("on-primary"); // "#ffffff"
palette.color("text", "dark"); // "#f4f4f4"

it("keeps every text colour readable", () => {
  expect(palette.problems([
    { text: "text", background: "background", minimum: WCAG_CONTRAST.AAA },
    { text: "accent", background: "background" },
    { text: "on-primary", background: "primary" },
  ])).toEqual([]);
});
```

| Member | Description |
| ------ | ----------- |
| `color(token, scheme?)` | The `#rrggbb` of a token: `primary`, `primary-300`, `neutral-40`, `on-primary`, `black`, `white`, `contrast` or a semantic colour (its `light` token by default). Throws a `RangeError` for a token the palette has not. |
| `on(color)` | The readable text colour on a hex colour: the palette's black or white. |
| `contrast(text, background, scheme?)` | The WCAG 2 contrast ratio of two tokens. |
| `problems(pairs, schemes?)` | The pairs below their `minimum` (default `WCAG_CONTRAST.AA`, 4.5) in each scheme (default both), with their ratio: empty when all are readable. |
| `chartProblems(tokens, options, schemes?)` | Chart series colours, by token, that are hard to see or to tell apart, in each scheme (default both); `surface` is a token. See [Chart colours](#chart-colours). |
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

The base colours and their `on-` colours are the same in both schemes, as the CSS writes them.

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

## Chart colours

A chart's series colours need more than text contrast: each must be visible on the chart's background and the
neighbours must stay apart, also for colour-blind readers. `chartColorProblems` checks plain colours,
`ThemePalette.chartProblems` checks palette tokens in both schemes, like `problems()`:

```typescript
import { chartColorProblems, ThemePalette } from "@telperion/palette";

it("keeps the chart colours apart", () => {
  expect(palette.chartProblems(["tertiary-500", "quaternary-500"], { surface: "white" })).toEqual([]);
  expect(chartColorProblems(["#257de0", "#d9581c"], { surface: "#ffffff" })).toEqual([]);
});
```

| Check | Light | Dark | Of |
| --- | --- | --- | --- |
| `lightness` (OKLCH L) | 0.43–0.78 | 0.48–0.70 | each colour |
| `chroma` (OKLCH C) | ≥ 0.10 | ≥ 0.10 | each colour: below, it reads as grey |
| `color-vision` (OKLab ΔE ×100) | ≥ 8 | ≥ 8 | neighbours, simulated for protan and deutan readers |
| `normal-vision` (OKLab ΔE ×100) | ≥ 15 | ≥ 15 | neighbours |
| `contrast` (WCAG) | ≥ 3:1 | ≥ 3:1 | each colour against `surface` |

Options: `surface` (required), `scheme` (`chartColorProblems` only, default `light`), `pairs: 'all'` to check every
pair instead of neighbours (scatter plots, maps), and `limits` to change a range, e.g.
`{ 'color-vision': [6, Infinity] }` when the series also have direct labels. Each problem names the `check`, the
`colors` (or tokens), their `series` positions, the `scheme`, the `vision` for `color-vision`, the measured
`value` and the `limit`. The defaults are `CHART_COLOR_LIMITS`.

## The `--tp-color-*` contract

`@telperion/elements` reads `--tp-color-<name>` and `--tp-color-on-<name>` for the names in `TP_COLOR_NAMES`
(`primary`, `secondary`, `tertiary`, `quaternary`, `success`, `warning`, `danger`), plus `--tp-color-black`,
`--tp-color-white`, `--tp-color-neutral`, `--tp-color-contrast` and their `on-` colours. Give `palette()` colours with these
names and the default prefix, and the elements follow the palette.

## License

MIT
