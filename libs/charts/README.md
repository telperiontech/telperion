# @telperion/charts

[![npm](https://img.shields.io/npm/v/@telperion/charts.svg)](https://www.npmjs.com/package/@telperion/charts)
[![TypeScript](https://badges.frapsoft.com/typescript/version/typescript-next.svg?v=101)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Opinionated, accessible chart elements built with Lit. Write the data as HTML children or set it from JS; the
chart draws one value axis from zero, a colour-blind-safe palette, a legend, a tooltip on hover and keyboard focus,
and dark mode, without options to get them right.

**Part of the [Telperion](https://github.com/telperiontech/telperion) monorepo**

## Installation

```bash
npm install @telperion/charts
# or
pnpm add @telperion/charts
```

## Features

- 📊 **One element per form**: `<tpc-columns>`, `<tpc-bars>`, `<tpc-line>`, `<tpc-area>`, `<tpc-sparkline>`, `<tpc-meter>`
- 🧩 **Data as children**: `<tpc-category>` and `<tpc-series>`, the same in every axis chart
- 🔁 **One flow**: the JS API (`chart.categories`, `chart.series`) writes those children, so HTML and JS changes take the same path
- 🎨 **Colours in CSS**: a validated default palette (light and dark), overridable per series, per position or globally, with custom properties
- ♿ **Accessible**: one focus target per category that reads out all its values, arrow keys, a tooltip that follows hover and focus, a legend for two or more series
- 💶 **Money and units**: values in a currency's minor unit, formatted with `Intl` in full (tooltip) and compact (axis)
- 🖌️ **Two engines**: SVG (default), or `engine="canvas"`, painted off the main thread in one shared worker
- 🌗 **Dark mode** from `light-dark()` pairs: set `color-scheme` and the chart follows

## Usage

Import the element you use; each import defines its element.

```ts
import '@telperion/charts/columns';
```

```html
<tpc-columns label="Partner sales" currency="EUR">
  <tpc-category label="Acme"></tpc-category>
  <tpc-category label="Globex" long-label="Globex Corporation"></tpc-category>
  <tpc-series name="Invoiced" values="420000 310000"></tpc-series>
  <tpc-series name="Paid" values="400000 250000"></tpc-series>
</tpc-columns>
```

The values are in the currency's minor unit (cents), as money is stored: `420000` is €4,200.00.

### The JS API

Setting `categories` or `series` creates, updates (by `key`) and removes the children; reading them gives back
what the children hold. Replace the arrays to change the data.

```ts
const chart = document.querySelector('tpc-line')!;

chart.categories = [
  { label: 'Jan', longLabel: 'January 2026' },
  { label: 'Feb', longLabel: 'February 2026' },
  { label: 'Mar', longLabel: 'March 2026' },
];
chart.series = [{ key: 'mrr', name: 'MRR', values: [980000, 1010000, 1100000], style: { color: 'var(--color-primary-500)' } }];
```

`style` writes the series' `--tpc-series-*` custom properties inline, keyed in camelCase (`color` ↔
`--tpc-series-color`). Its keys are a TypeScript type, `TpcSeriesStyle`; in v1 it has `color`.

In Angular, bind the properties: `<tpc-columns [categories]="categories()" [series]="series()">`, with
`CUSTOM_ELEMENTS_SCHEMA`.

## Elements

### Axis charts: `<tpc-columns>`, `<tpc-bars>`, `<tpc-line>`, `<tpc-area>`

| Element | Draws |
| --- | --- |
| `<tpc-columns>` | Vertical bars per category, grouped or `stacked` |
| `<tpc-bars>` | Horizontal bars, for ranked lists and long names; grouped or `stacked` |
| `<tpc-line>` | One 2px line per series, the last point marked, a crosshair on the active category |
| `<tpc-area>` | Lines with a faint fill down to zero (not stacked) |

| Attribute | Values | Default | Meaning |
| --- | --- | --- | --- |
| `label` | text | — | The chart's accessible name |
| `currency` | ISO 4217 | — | Values are money in this currency's minor unit |
| `unit` | an `Intl` unit (`percent`, `kilobyte`, …) | — | Values are in this unit |
| `locale` | BCP 47 | the nearest `lang`, else the browser's | Formatting |
| `engine` | `svg` · `canvas` | `svg` | How it is drawn, never what; read when the chart connects |
| `stacked` | boolean | `false` | `<tpc-columns>`, `<tpc-bars>`: stack the series instead of grouping them |

Children:

| Element | Attributes |
| --- | --- |
| `<tpc-category>` | `label` (axis), `long-label` (tooltip and focus label; default `label`), `key` (default `label`) |
| `<tpc-series>` | `name`, `values` (space or comma separated; `-` is a gap), `key` (default `name`) |

`values` is also a property that takes an array (`null` is a gap). Keys keep a series' colour and marks with
the series when others come and go.

At most eight series are drawn: a ninth has no colour that stays distinguishable. Fold the rest into "Other" or
split the chart.

The value axis starts at zero and ends on a round number. When every value is a whole number (counts, or money
in whole major units), its ticks are whole too: subscriptions started per month, 0 to 2, get 0, 1 and 2, never
0.5 or 1.5.

### `<tpc-sparkline>`

A word-sized trend for a table cell or a stat tile: no axes, legend or tooltip; the last point marked. Its
accessible name adds the lowest, highest and last value.

```html
<tpc-sparkline values="12 14 13 18 21" label="Signups, last 5 weeks">21</tpc-sparkline>
```

Attributes: `values`, `kind` (`line` · `columns`), `label`, `currency`, `unit`, `locale`. Its colour is
`--tpc-sparkline-color`. The text content shows until the element upgrades.

### `<tpc-meter>`

One value against a range, with `role="meter"`:

```html
<tpc-meter value="7200" max="10000" label="Storage used" unit="percent"></tpc-meter>
```

Attributes: `value`, `min` (`0`), `max` (`1`), `label`, `currency`, `unit`, `locale`. Its fill is
`--tpc-meter-color`.

## Colours

Every colour is a custom property, so a product themes charts with CSS only.

### Series colours: three layers

```css
/* 1. One series */
tpc-series[name='Paid'] { --tpc-series-color: var(--color-success-500); }

/* 2. The Nth series of every chart */
:root { --tpc-series-default-color-1: var(--color-primary-500); }

/* 3. The palette itself */
:root { --tpc-default-color-1: light-dark(#1f6fd1, #4b9bf0); }
```

A series uses `--tpc-series-color`, else `--tpc-series-default-color-N` for its position, which is
`--tpc-default-color-N` unless set. The defaults live in `@layer tpc-defaults`, so any product rule wins.

The default palette, checked with `chartColorProblems` from `@telperion/charts/colors` (lightness band, chroma,
colour-blind and normal-vision separation of neighbours, 3:1 against the surface) on white and on `#191919`:

| N | Light | Dark |
| --- | --- | --- |
| 1 | `#257de0` | `#338ced` |
| 2 | `#d9581c` | `#e76624` |
| 3 | `#00866c` | `#00a888` |
| 4 | `#b07800` | `#d28e05` |
| 5 | `#d6407f` | `#e24d8b` |
| 6 | `#008a17` | `#0aac23` |
| 7 | `#6a4ce2` | `#9887ef` |
| 8 | `#d9302f` | `#eb6263` |

If you map the series to your own palette, check it the same way in a test. `@telperion/charts/colors` has no
DOM and defines no element, so it runs in Node:

```ts
import { chartColorProblems } from '@telperion/charts/colors';

expect(chartColorProblems(['#…', '#…', '#…'], { surface: '#ffffff' })).toEqual([]);
expect(chartColorProblems(['#…', '#…', '#…'], { surface: '#191919', scheme: 'dark' })).toEqual([]);
```

With a `ThemePalette` from `@telperion/palette`, read the tokens in each scheme with `palette.color(token, scheme)`
and check those colours. Every check's range can be overridden with `limits` (defaults in `CHART_COLOR_LIMITS`),
and `pairs: 'all'` checks every pair instead of neighbours only.

### Chrome colours

| Custom property | Default | Used for |
| --- | --- | --- |
| `--tpc-grid` | 12% of the text colour | Gridlines |
| `--tpc-baseline` | 40% of the text colour | The zero line |
| `--tpc-text` | the text colour | Legend, tooltip values |
| `--tpc-text-secondary` | 65% of the text colour | Axis labels |
| `--tpc-surface` | `Canvas` | The 2px gaps between bars, the ring around dots |
| `--tpc-tooltip-surface` | `Canvas` | Tooltip background |
| `--tpc-tooltip-border` | `--tpc-grid` | Tooltip border |
| `--tpc-tooltip-text` | `--tpc-text` | Tooltip text |
| `--tpc-plot-height` | `10rem` (bars: 2rem per category) | The plot's height |

Derived from the chart's own text colour, they suit any theme without settings.

### Dark mode

The palette is `light-dark()` pairs: give the page (or the chart) `color-scheme: dark`, or `light dark` to follow
the system, and the dark steps are used.

## Accessibility

- Each category is a focus target with `role="img"` and a label with all its values: "Globex Corporation:
  Invoiced €3,100.00, Paid €2,500.00". The chart is one tab stop; arrow keys, Home and End move between
  categories.
- The tooltip opens on hover and on focus, shows the same values, and is `aria-hidden` because the focus label
  already says everything. It is a `<tp-popover>` from `@telperion/elements` in the top layer, so an
  `overflow: hidden` card never clips it.
- Two or more series get a legend, so a series is never told apart by colour alone.
- Labels and values wear text colours, never the series colour.

## The canvas engine

`engine="canvas"` hands the plot's canvas to one module worker shared by every chart on the page, which paints
the same scene the SVG engine would. Focus targets, labels, legend and tooltip stay in the DOM. The worker is
loaded as `new URL('./canvas-worker.js', import.meta.url)`, which Vite, webpack 5 and Angular's builder bundle
on their own. Where a canvas cannot be handed to a worker, the chart draws with SVG.

## Entry points

| Import | Defines |
| --- | --- |
| `@telperion/charts` | everything |
| `@telperion/charts/columns` · `bars` · `line` · `area` | that chart, `<tpc-category>` and `<tpc-series>` |
| `@telperion/charts/sparkline` | `<tpc-sparkline>` |
| `@telperion/charts/meter` | `<tpc-meter>` |
| `@telperion/charts/scene` | the pure scene builders and the model (no DOM), for tests and custom engines |
| `@telperion/charts/colors` | `chartColorProblems` and `CHART_COLOR_LIMITS`, to check series colours in tests (no DOM) |

The entry points that define elements are listed in the package's `sideEffects`, so bundlers that tree-shake
(esbuild and Angular's builder, Rollup, webpack) keep a bare `import '@telperion/charts/line'`. `/scene` and
`/colors` stay side-effect free.

## Browser support

Custom elements, the Popover API, `light-dark()` and `color-mix()`: current Chromium, Firefox and Safari. The
canvas engine needs `OffscreenCanvas` (Safari 16.4+). Tested in Chromium, Firefox and WebKit.

## Design

The decisions and why: [docs/DESIGN.md](docs/DESIGN.md).

## License

MIT
