# `@telperion/charts` — design (v1)

Status: **agreed with the owner, except the element names (§11)**. Nothing is built yet.

A small library of opinionated chart elements for the charts our products actually have: monthly MRR lines,
subscriptions per month, partner sales, a quota meter, a trend in a table cell. The dataviz rules are built in,
so a consumer cannot get them wrong: a fixed categorical colour order (never cycled), one value axis, bars from
a zero baseline, thin marks, a legend for two or more series, recessive axes and grid, a tooltip on hover and
keyboard focus, dark mode chosen from the same palette, and text never in a series colour.

The first consumer is paydesk's `<paydesk-month-chart>` (HTML plus SVG paths, a model class that computes the
axis with `niceCeil`, a tooltip on hover and focus). This library generalises it.

## 1. Package

- `@telperion/charts`, a new library in `libs/charts`, Lit custom elements like `@telperion/elements`, built
  with `@telperion/nx-utils:ts-builder` (esm/cjs per file, types).
- Element prefix `tpc-`.
- Dependencies: `lit`, `@lit-labs/signals`, `d3-scale`, `d3-shape`, `d3-array` (per module, never `d3`),
  `@telperion/dom-utils` (`elementSize`, `cssValues`, `adoptStyles`), `@telperion/js-utils` (`currencyDigits`,
  math), `@telperion/elements/popover` (tooltip), `@telperion/messenger/worker` (canvas worker).
  The series-colour check is charts' own (`@telperion/charts/colors`, §9); `@telperion/palette` is not a dependency.
- One entry point per element, plus `/scene` (the pure scene builders: no DOM, safe in Node and in a worker) and
  `/colors` (the series-colour check, no DOM).
- The published `sideEffects` lists the root entry point, the element entry points (`/columns`, `/line`, …),
  every `*-element` module and the canvas worker. An entry point left off it is side-effect free to a bundler, and
  esbuild drops a bare `import '@telperion/charts/line'` without ever reaching `line-element`. A spec bundles each
  entry point with esbuild and those patterns, and checks which elements it defines (`/scene` and `/colors`:
  none, and no code at all).

## 2. Elements

One element per form, sharing the same child elements. There is no generic `<tpc-chart kind>`.

| Element | Form |
| --- | --- |
| `<tpc-columns>` | Vertical bars per category, grouped or `stacked` |
| `<tpc-bars>` | Horizontal bars: ranked lists (partners by sales) |
| `<tpc-line>` | One to eight lines |
| `<tpc-area>` | Lines with a faint fill to the baseline (not stacked) |
| `<tpc-sparkline>` | A word-sized trend: no axes, legend or tooltip |
| `<tpc-meter>` | One value against a range |

There is **no table view**. Accessibility rests on the keyboard focus targets with their `aria-label`s and the
tooltip (§7).

### Children: `<tpc-category>` and `<tpc-series>`

```html
<tpc-columns currency="EUR" label="Partner sales">
	<tpc-category label="Acme"></tpc-category>
	<tpc-category label="Globex"></tpc-category>
	<tpc-series name="Invoiced" values="420000 310000"></tpc-series>
	<tpc-series name="Paid" values="400000 250000"></tpc-series>
</tpc-columns>
```

| Element | Attribute / property | Meaning |
| --- | --- | --- |
| `<tpc-category>` | `label` | The short name on the axis |
| | `long-label` | The full name in the tooltip and the focus label (default: `label`) |
| | `key` | A stable identity (default: `label`) |
| `<tpc-series>` | `name` | The series' name in the legend, tooltip and focus label |
| | `values` (property: `(number \| null)[]`) | One value per category, in the minor unit for money; `null` is a gap. The attribute is a space-separated list and only one way to set the property |
| | `key` | A stable identity (default: `name`) |

In Angular:

```html
<tpc-columns currency="EUR" label="Partner sales">
	@for (p of partners(); track p.id) {
		<tpc-category [label]="p.name" />
	}
	<tpc-series name="Invoiced" [values]="invoiced()" />
</tpc-columns>
```

### The JS API writes the children

`chart.categories = [...]` and `chart.series = [...]` create, update and remove the child elements; the getters
read them back. So there is **one flow**: children → model → scene → engine. A chart is driven either by its
children (from a framework) or by the API, not both.

```ts
chart.series = [
	{
		name: 'Invoiced',
		values: invoiced,
		style: { color: 'var(--color-tertiary-500)', lineWidth: '3px' },
	},
	{ name: 'Paid', values: paid },
];
```

Values are replaced immutably (a new array), never mutated in place.

**Appearance always comes from CSS.** The API has no appearance fields of its own, only a `style` map that writes
the series' CSS custom properties inline on its `<tpc-series>`. Keys are the custom property without its
`--tpc-series-` prefix, in camelCase, like `dataset`: `borderColor` ↔ `--tpc-series-border-color`. The allowed
keys are a TypeScript type (`TpcSeriesStyle`), so a wrong key fails at compile time. Nothing checks them at run
time. Reading `chart.series[0].style` returns the inline values; values from a stylesheet belong to CSS and are
not in the map. A new appearance setting is one more custom property and one more field in the type. In v1 the
type has one key, `color`.

Chart-level properties (`--tpc-grid`, …) need no API: the chart is an element, so `style` or a stylesheet does it.

### Chart attributes

| Attribute | Values | Default | Meaning |
| --- | --- | --- | --- |
| `label` | text | — | The accessible name |
| `currency` | ISO 4217 | — | Values are money in this currency's minor unit |
| `unit` | an `Intl` unit (`percent`, …) | — | Values are in this unit; with neither, plain numbers |
| `locale` | BCP 47 | `lang` of the nearest ancestor, else the browser's | Formatting |
| `engine` | `svg` · `canvas` | `svg` | §5. Never changes what is drawn, only how |
| `stacked` | boolean | `false` | `<tpc-columns>`, `<tpc-bars>`: stack instead of group |

The size comes from CSS: the host is `display: block`, the plot `10rem` high by default (`--tpc-plot-height`).

`<tpc-sparkline values="12 14 13 18 21" label="Signups, last 5 weeks">` and
`<tpc-meter value="7200" max="10000" label="Storage used">` take their values as attributes and properties;
the meter has `role="meter"` with `aria-valuenow/min/max/valuetext`.

## 3. The scene model

Every form is a pure function from the model and the plot's size to a **scene**: plain, serialisable data that
both engines draw. Choosing an engine never changes the scene.

```ts
interface Scene {
	size: { width: number; height: number };   // the plot, CSS px
	value: { ticks: Tick[]; baseline: number };
	categories: Band[];                         // one per category: key, start, size, labels
	grid: Rule[];
	marks: Mark[];                              // in paint order
	legend: { key: string; name: string }[];   // empty for one series
}

type Mark =
	| { type: 'line'; series: string; points: Float64Array }   // x, y pairs; NaN breaks the line
	| { type: 'area'; series: string; points: Float64Array; base: Float64Array }
	| { type: 'bar'; series: string; category: string; x: number; y: number; width: number; height: number; end: 'top' | 'bottom' | 'left' | 'right' }
	| { type: 'dot'; series: string; category: string; x: number; y: number };
```

- Marks carry the series' and category's **stable keys**, never a colour and never an index. Colours are looked
  up by series key (§6); the tooltip tracks the active category by key.
- Text never appears in the scene: axis labels, legend and tooltip are HTML, in text colours.
- Built with `d3-scale` (`scaleLinear().nice()`, `scaleBand()`): the value domain always includes 0 and ends on a
  round number in **major units**. Lines go through `d3-shape`'s `line()` in both engines.
- When every value is whole (`model.whole`: counts, or money in whole major units), the value axis keeps whole
  ticks only, so a count from 0 to 2 reads 0, 1, 2 rather than 0, 0.5, 1, 1.5, 2. It is derived from the data, not
  an attribute: a fractional tick is never right for whole values, and a chart with one fractional value keeps
  d3's ticks.
- Bars carry their data end (`end`), which gets the 4px radius; the baseline end stays square. Bars are at most
  24px wide, with a 2px surface gap between neighbours. Lines are 2px.

### Ready for animation and live charts (later)

- Animation is a pure interpolation between two scenes, matched by keys, shared by both engines (in the worker
  for canvas). The draw is latest-wins.
- Live and time-axis charts later put x values inside the series (`times` plus `values`) instead of one
  `<tpc-category>` per point.
- Axis labels are HTML on the main thread while canvas marks are in the worker; they will crossfade.

### Layout

The shadow DOM is a CSS grid: legend on top; value-axis labels | plot; category labels under the plot. Labels
are HTML at the scene's coordinates, so there is no text measuring and the worker never draws text. The plot's
size comes from `elementSize` (`device-pixel-content-box` for canvas).

## 4. The SVG engine (default)

Lit `svg` templates in the plot box, drawn in CSS px (no `preserveAspectRatio="none"`, so rounded bar ends stay
round): grid, baseline, then the marks, filled and stroked with the series' resolved colours (§6).

## 5. The canvas engine, off the main thread

For dense data. `engine="canvas"`:

1. The plot holds a `<canvas>`. `transferControlToOffscreen()` hands it to **one shared module worker** per page,
   created on first use, which keeps the `OffscreenCanvas` contexts by chart id.
2. **`attach` is a raw `worker.postMessage({ type: 'tpc-canvas-attach', id, canvas }, [canvas])`**, because an
   `OffscreenCanvas` can only be transferred and messenger posts without a transfer list. The worker listens with
   a plain `message` listener for that type; messenger ignores messages that are not its own.
3. **`draw` and `detach` go through `@telperion/messenger/worker`**: a `CanvasEngine extends
   WorkerMessageClient` with `@Publish('tpc-canvas-draw') draw({ id, scene, colors, dpr })` and
   `@Publish('tpc-canvas-detach')`, a
   `CanvasWorkerHost extends WorkerMessageHost` with `@Subscribe`. Order is safe: the raw post is synchronous,
   messenger posts later on the same port. The scene is copied, not transferred: the main thread keeps it for
   hit testing.
4. The worker paints with the same mark rules as the SVG engine (`roundRect`, `d3-shape` lines).

Hit testing is the same for both engines: the pointer's position is looked up in the scene's category bands.

Built:

- The worker is started as `new Worker(new URL('./canvas-worker.js', import.meta.url), { type: 'module' })`, the
  file's name in the published package, where the consumer's bundler finds it. The package therefore ships
  per-file ESM and CJS only: a flat bundle would move the URL away from the worker file. The browser specs run on
  the sources, where a small Vite middleware in `vitest.browser.config.ts` serves the `.ts` for that `.js`.
- Where a canvas cannot be handed to a worker (no `transferControlToOffscreen`, e.g. WebKit before Safari 16.4 and
  Playwright's WebKit on Windows), `engine="canvas"` draws with SVG. This is the only feature check, in
  `Surfaces.create`.

## 6. Colours

### Series colours: three layers

| Custom property | Set by | Meaning |
| --- | --- | --- |
| `--tpc-series-color` | the product, on one `<tpc-series>` | This series' colour. Follows the entity, so a filter never repaints the others |
| `--tpc-series-default-color-1` … `-8` | the product, globally (optional) | The colour of the Nth series without its own colour |
| `--tpc-default-color-1` … `-8` | the library | The validated default palette |

Each layer defaults to the one below. The library adopts one stylesheet into the document (`adoptStyles`), in a
cascade layer, so any unlayered product CSS wins whatever its specificity or load order:

```css
@layer tpc-defaults {
	:root {
		--tpc-default-color-1: light-dark(#257de0, #338ced);
		/* … */
		--tpc-series-default-color-1: var(--tpc-default-color-1);
		/* … */
	}
	tpc-series:nth-of-type(1) { --tpc-series-color: var(--tpc-series-default-color-1); }
	/* … up to 8 */
}
```

The chart reads only `--tpc-series-color` from each `<tpc-series>` with `cssValues` (light-DOM variables do not
reach the shadow SVG), for both engines: one path. The whole assignment is CSS; there is no branch in JS.

```css
/* paydesk: brand colours for the first two series of every chart */
:root {
	--tpc-series-default-color-1: var(--color-tertiary-500);
	--tpc-series-default-color-2: var(--color-quaternary-500);
}
/* one series that must keep its colour when others are filtered out */
tpc-series[name='Invoiced'] { --tpc-series-color: var(--color-tertiary-500); }
```

### The default palette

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

It passes every check in both modes (light on white, dark on `#191919`): lightness band and chroma floor 8/8;
adjacent-pair colour-blind ΔE worst 9.4 light / 10.1 dark; normal-vision ΔE worst 18.7 / 21.1; all ≥ 3:1 on the
surface. The light steps are darker than a typical categorical set because, without a table view, 3:1 is
required.

- Dark mode is chosen, not flipped: `light-dark()` pairs follow `color-scheme`.
- A ninth series is never cycled: without its own colour it is undefined. The docs say to fold into "Other".
- Status colours (success, warning, danger) are never series colours.
- `@telperion/palette`'s `--tp-color-*` are not the defaults: measured, their yellows fall outside the lightness
  band and below 2:1 on white, and their green and yellow are 7.9 ΔE apart for deuteranopes.

### Chrome colours

One layer each (no assignment to separate from the value), in the same `@layer tpc-defaults`:

| Custom property | Default | Used for |
| --- | --- | --- |
| `--tpc-grid` | `color-mix(in oklab, currentColor 12%, transparent)` | Gridlines (1px) |
| `--tpc-baseline` | `color-mix(in oklab, currentColor 40%, transparent)` | The zero line |
| `--tpc-text` | `currentColor` | Tooltip values, axis title |
| `--tpc-text-secondary` | `color-mix(in oklab, currentColor 65%, transparent)` | Tick and category labels |
| `--tpc-surface` | `Canvas` | 2px gaps between bars, 2px ring around dots |
| `--tpc-tooltip-surface` | `Canvas` | Tooltip background |
| `--tpc-tooltip-border` | `var(--tpc-grid)` | Tooltip border |
| `--tpc-tooltip-text` | `var(--tpc-text)` | Tooltip text |

Derived from `currentColor`, they work in any theme without settings and follow the product's text colour.

Built:

- The defaults are fallbacks at the use site, not declarations in `@layer tpc-defaults`: the chart's shadow styles
  resolve them into internal properties on `:host` (`--tpc-c-grid: var(--tpc-grid, color-mix(…currentColor…))`),
  so `currentColor` is the chart's text colour, never the one at `:root`. `--tpc-c-*` are internal and not API.
- The engines get absolute colours from `ResolvedColors` (`src/utils/resolved-colors.ts`), not from `cssValues`:
  a registered `<color>` property keeps `currentColor` unresolved in its computed value
  (`color-mix(in oklab, currentcolor 12%, …)`), which a canvas in a worker cannot paint, and a change of the text
  colour would not be heard. `ResolvedColors` reads each property through the `color` of an invisible probe with
  a 1ms colour transition, which is always absolute and changes with the theme, `color-scheme` and text colour.
  It is a candidate for `@telperion/dom-utils` (a `syntax: '<color>'` mode of `cssValues` that resolves).
- Secondary text is 65% of the text colour: on white about #595959 (7:1), on the dark surface about 9:1.

## 7. Accessibility and the tooltip

- The chart has one focus target per category (`tabindex`, `role="img"`, an `aria-label` with all its values:
  "February 2026: Invoiced €10,100.00, Paid €900.00"). Hit targets are the category bands, larger than the marks.
- An **active category** is one stream: `merge(hover, focus)` → the active key. The tooltip follows it, so mouse
  and keyboard take the same path, in both engines.
- The tooltip is a `<tp-popover mode="manual" trigger="manual">` anchored to the active focus target (its
  `target` is resolved in the chart's shadow root): it opens in the top layer, so an `overflow: hidden` card
  never clips it, and flips at the edges. `manual` so it never closes the page's other popovers. It is
  `aria-hidden`, as the focus label already says everything.
- Its content is fixed in v1: the category's long label, then one row per series with a colour swatch, the name
  and the full value, in text colours.
- On line and area charts the tooltip anchors to the category's column, with a vertical crosshair.
- The legend (two or more series) is a swatch and the name in the text colour.
- `prefers-reduced-motion`: v1 has no animation.
- The modules touch no DOM at import time, so importing them on a server is safe.

## 8. Formatting

- `currency` → values are integers in the minor unit (`currencyDigits`), divided once at the edge into major
  units, so the scale, ticks and formatters see one shape.
- One `Intl.NumberFormat` for full values (tooltip, focus labels) and one with `notation: 'compact'` for the axis.
- The locale is `locale`, else the nearest `lang`, else the browser's.

## 9. Changes in other libraries, in this task

- **`@telperion/elements`: an `open` property on `<tp-popover>`** (reflecting, like `<tp-dialog>`'s), so the
  chart binds `?open=${…}` instead of calling `showPopover()`/`hidePopover()`. Its own commit on this branch.
- **The colour math in `@telperion/js-utils/color`**, as its own branch and PR (#180): `toOklab`, `toOklch`,
  `deltaE` (OKLab ×100) and `simulateColorVision(color, 'protan' | 'deutan' | 'tritan')`.
- **The series-colour check lives in charts**, `@telperion/charts/colors`: `chartColorProblems(colors, { surface })`.
  Checks: lightness band (L 0.43–0.78 light, 0.48–0.70 dark), chroma ≥ 0.10, adjacent colour-blind ΔE ≥ 8,
  normal-vision ΔE ≥ 15, 3:1 against the surface; each range overridable (`limits`). Charts tests its default
  palette with it, and products test their mapping: `expect(chartColorProblems(colors, { surface })).toEqual([])`.
  It was first written in `@telperion/palette` (with `ThemePalette.chartProblems`), and moved: these are
  data-visualisation rules, and palette is a design-system library that knows nothing about charts.
- **Follow-up, not in this task:** `@telperion/messenger`'s worker transport swallows `postMessage` errors
  (e.g. a `DataCloneError`), so an `@Request` hangs.
- **Maybe:** `cssValues` takes one `syntax` per call; reading colours, lengths and keywords together may need a
  per-name syntax option in `@telperion/dom-utils`. Not needed in v1: charts reads only colours, through
  `ResolvedColors` (§6).

## 10. v1, and later

**v1:** the six elements of §2; both engines for the four axis forms, SVG only for the sparkline and the meter;
negative values below the baseline. Tests in Vitest browser mode in Chromium, Firefox and WebKit; the scene
builders also in plain Vitest.

**Later:** a time axis and live data; animation between scenes; stacked areas; reference lines and annotations;
direct labels at line ends; texture fill for forced colours and print; a custom tooltip template; building the
scene in the worker; Declarative Shadow DOM for SSR; legend toggling, zoom and brush; a docs app with live demos;
a table view (below).

### Proposal: an optional table view

Products that drew their own charts often put a "Show as a table" `<details>` under each one, for people who want
the exact numbers, for copying, and for print. The model already holds everything a table needs (categories,
series names, full values through `model.format.full`), so the chart could render it without new data:

- An opt-in `table` attribute on the axis charts adds a `<details>` after the plot, with a `<summary>` ("Show as
  a table", overridable through a `table-label` attribute or a `table-summary` slot for translations) and a
  `<table>`: one row per category (its long label as the row header), one column per series, values in full,
  gaps as "–". The same text `ChartModels.describe` reads out, laid out as a grid.
- It is HTML in the shadow root, in text colours, styled through parts (`part="table"`), and it does not change
  the scene or either engine.
- Not on by default: the focus targets already give every value to keyboard and screen-reader users, so the table
  is a convenience, not the accessible path.

## 11. Open questions

None left for v1: the element names in §2 were agreed before building.
