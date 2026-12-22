# `@telperion/charts` — design (v1)

Status: **draft, for discussion**. Nothing is built yet.

A small library of opinionated chart elements for the charts our products actually have: monthly MRR lines,
subscriptions per month, partner sales, a quota meter, a trend in a table cell. The dataviz rules are built in,
so a consumer cannot get them wrong: a fixed categorical colour order (never cycled), one value axis, bars from
a zero baseline, thin marks, a legend for two or more series, recessive axes and grid, a tooltip on hover and
keyboard focus that never gates a value, a table view, dark mode from the same palette, and text never in a
series colour.

The first consumer is paydesk's `<paydesk-month-chart>` (HTML plus SVG paths, a model class that computes the
axis with `niceCeil`, a tooltip on hover and focus, "Show as a table"). This library generalises it.

## 1. Package

- `@telperion/charts`, a new library in `libs/charts`, Lit custom elements like `@telperion/elements`, built
  with `@telperion/nx-utils:ts-builder` (esm/cjs per file, types).
- Element prefix `tpc-`.
- Dependencies: `lit`, `@lit-labs/signals`, `d3-scale`, `d3-shape`, `d3-array` (per module, not `d3`),
  `@telperion/dom-utils` (`elementSize`, `cssValues`), `@telperion/js-utils` (`currencyDigits`, math),
  `@telperion/elements/popover` (tooltip), `@telperion/messenger/worker` (canvas worker).
- Entry points: `@telperion/charts` (everything), `/chart`, `/sparkline`, `/meter`, and `/scene` (the pure
  scene builders: no DOM, safe in Node and in a worker).

## 2. Elements and their HTML

### The data is a `<table>`

An axis chart reads its data from a plain HTML table among its children:

```html
<tpc-chart kind="line" currency="EUR">
  <table>
    <caption>MRR in EUR</caption>
    <thead>
      <tr><th>Month</th><th>MRR</th><th>New</th></tr>
    </thead>
    <tbody>
      <tr><th abbr="Jan">January 2026</th><td data-value="980000">€9,800.00</td><td data-value="120000">€1,200.00</td></tr>
      <tr><th abbr="Feb">February 2026</th><td data-value="1010000">€10,100.00</td><td data-value="90000">€900.00</td></tr>
    </tbody>
  </table>
</tpc-chart>
```

| Table part | Meaning |
| --- | --- |
| `<caption>` | The chart's name: its accessible name and the table's caption |
| `<thead>` cells after the first | The series names, in slot order (slot 1 is the first column) |
| Row header (`<th>` of a body row) | A category (a month, a partner); `abbr` is its short form on the axis, the text is the full form in the tooltip and the table |
| `<td>` | One value: `data-value` is the number (in the minor unit for money); the text is how it reads. Without `data-value` the text is the number. An empty cell is a gap (no mark) |

Why a table, rather than `<tpc-series>` / `<tpc-point>` children:

- **It is the table view.** The same markup is the "Show as a table" fallback: no second rendering to keep in
  sync, and the cells read exactly as the server or the framework wrote them.
- **It renders before the element upgrades**, and without JavaScript: a server-rendered page or an SSR
  framework shows a real, accessible table at once; the chart replaces it when the module loads. Unknown
  `<tpc-point>` elements would show as a run of inline text.
- **Frameworks need nothing special**: Angular `@for`, React `map`, or a template engine writes rows. Changes
  are picked up by a `MutationObserver`, so any framework's DOM updates redraw the chart.

After the upgrade the table is slotted into a closed `<details>` ("Show as a table", text overridable with
`table-label`), under the chart.

### The JS property

`chart.data = { categories, series }` is the same model the table is read into
(`{ categories: [{ label, short? }], series: [{ name, values: (number | null)[], labels?: string[] }] }`).
When it is set, the element writes the table itself (into its shadow root) from it, so both inputs lift into one
model and one rendering path; the light-DOM table is ignored while `data` is set.

### `<tpc-chart>`

| Attribute | Values | Default | Meaning |
| --- | --- | --- | --- |
| `kind` | `line` · `area` · `columns` · `bars` | `line` | The form (§7) |
| `stacked` | boolean | `false` | Columns, bars: stack the series instead of grouping them |
| `currency` | ISO 4217 | — | Values are money in this currency's minor unit |
| `unit` | an `Intl` unit (`percent`, `kilobyte`, …) | — | Values are in this unit; without `currency` or `unit` they are plain numbers |
| `locale` | BCP 47 | `lang` of the nearest ancestor, else the browser's | Number and axis formatting |
| `engine` | `svg` · `canvas` | `svg` | §5. Never changes what is drawn, only how |
| `label` | text | the `<caption>` | Accessible name when there is no caption |
| `table-label` | text | `Show as a table` | The disclosure's summary |

Events: none in v1 apart from what the platform gives (`focus`, …). The size comes from CSS: the host is
`display: block`, the plot `10rem` high by default (`--tpc-plot-height`).

### `<tpc-sparkline>`

A word-sized trend for a table cell or a stat tile: no axes, no legend, no tooltip, the last point marked.

```html
<tpc-sparkline values="12 14 13 18 21" label="Signups, last 5 weeks">21</tpc-sparkline>
```

`values` (space-separated numbers), `kind` (`line` · `columns`), `label`. The text content is what shows before
the upgrade (and stays as the accessible description). It is `1em` high and `5em` wide by default, so it
follows the surrounding font size. Its accessible name is the label plus "lowest, highest, last".

### `<tpc-meter>`

One value against a range: a quota, a progress, a share.

```html
<tpc-meter value="7200" max="10000" unit="percent" label="Storage used">72%</tpc-meter>
```

`value`, `min` (0), `max` (1), `currency`/`unit`/`locale` as above, `label`. `role="meter"` with
`aria-valuenow/min/max/valuetext`. A track and a fill in slot 1 (4px rounded end), the value as text next to it
in the text colour. The text content shows before the upgrade.

## 3. The scene model

Every form is a pure function from the data and the plot's size to a **scene**: plain, serialisable data that
both engines draw. Choosing an engine never changes the scene.

```ts
interface Scene {
  size: { width: number; height: number };          // the plot, CSS px
  value: { ticks: Tick[]; baseline: number };       // position along the value axis, label
  categories: Band[];                                // one per category: start, size, short + long label
  grid: Rule[];                                      // hairlines at the ticks
  marks: Mark[];                                     // in paint order
  legend: { name: string; slot: Slot }[];            // empty for one series
}

type Slot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

type Mark =
  | { type: 'line'; slot: Slot; series: number; points: Float64Array }            // x, y pairs; NaN breaks the line
  | { type: 'area'; slot: Slot; series: number; points: Float64Array; base: Float64Array }
  | { type: 'bar'; slot: Slot; series: number; category: number; x: number; y: number; width: number; height: number; end: 'top' | 'bottom' | 'left' | 'right' }
  | { type: 'dot'; slot: Slot; series: number; category: number; x: number; y: number };
```

- **Marks carry a colour slot, never a colour.** Text never appears in the scene: axis labels, legend,
  tooltip and table are HTML (below), so they wear text colours and are crisp, selectable and translatable.
- Lines are point arrays, not SVG path strings: the SVG engine and the canvas engine both feed them to
  `d3-shape`'s `line()` (to a string, or `.context(ctx)`), and a `Float64Array` moves to the worker cheaply.
- Bars carry their data end (`end`), which gets the 4px radius; the baseline end stays square.
- Built with `d3-scale` (`scaleLinear().nice()`, `scaleBand()`), so the value domain always includes 0 and ends
  on a round number in **major units** (`€100`, not `10000` cents).

### Layout

The element's shadow DOM is a CSS grid: legend on top; value-axis labels | plot; category labels under the plot;
the table disclosure last. Labels are HTML positioned at the scene's coordinates (as in paydesk), so the
layout needs no text measuring, and the canvas worker never draws text. The plot's size comes from
`elementSize` (`device-pixel-content-box` for canvas), and the scene is rebuilt when it changes.

## 4. The SVG engine (default)

Lit `svg` templates in the plot box, drawn in CSS px (no `preserveAspectRatio="none"`, so rounded bar ends stay
round): hairline grid, the baseline, then the marks. A mark's `fill`/`stroke` is `var(--tpc-color-<slot>)`, so
theme changes need no JavaScript at all. Fits up to a few thousand marks; the default for everything we have.

## 5. The canvas engine, off the main thread

For dense data (long daily series, many charts on a page). `engine="canvas"`:

1. The plot holds a `<canvas>`; `transferControlToOffscreen()` hands it to **one shared module worker** per page
   (`new Worker(new URL('./canvas-worker.js', import.meta.url), { type: 'module' })`, created on first use),
   which keeps the `OffscreenCanvas` contexts by chart id.
2. The main thread reads the colours with `cssValues(shadowRoot, ['--tpc-color-1', …, '--tpc-grid', '--tpc-baseline'])`:
   registered as `<color>`, resolved (`oklab(…)`), and given again on every theme or `color-scheme` change.
3. Each time the scene, the colours or the device pixel ratio change, the main thread posts
   `draw(id, scene, colours, dpr)`; the worker resizes the backing store and paints with the same mark rules
   as the SVG engine (`roundRect` for bar ends, `d3-shape` lines). The latest draw wins; older ones are dropped.
4. `detach(id)` on disconnect.

Messaging goes through `@telperion/messenger/worker` (`WorkerMessageClient` on the main thread,
`WorkerMessageHost` in the worker, `@Request`/`@Listen` per message). The scene is still built on the main
thread in v1 (it also drives hit testing and the HTML labels); moving the scene build into the worker is for
later, when data is big enough to need it.

Hit testing is the same for both engines: the pointer's position is looked up in the scene's category bands
(`d3-array` `bisector`), never in the canvas.

## 6. Colours

| Custom property | Default | Used for |
| --- | --- | --- |
| `--tpc-color-1` … `--tpc-color-8` | the validated categorical order below, as `light-dark()` pairs | Series, in slot order |
| `--tpc-grid` | `color-mix(in oklab, currentColor 12%, transparent)` | Gridlines |
| `--tpc-baseline` | `color-mix(in oklab, currentColor 30%, transparent)` | The zero line |
| `--tpc-text-secondary` | `color-mix(in oklab, currentColor 65%, transparent)` | Axis labels, legend, tooltip headings |
| `--tpc-surface` | `Canvas` | The tooltip, the ring around dots |

Default order (blue, orange, aqua, yellow, magenta, green, violet, red), light / dark:
`#257de0/#338ced`, `#f47230/#e76624`, `#00b894/#00a888`, `#f2a600/#d28e05`, `#ee7fac/#e24d8b`,
`#008a17/#0aac23`, `#6a4ce2/#9887ef`, `#ec4647/#eb6263`. This order passes the adjacent-pair colour-blindness
checks in both modes (worst ΔE 11.8 light / 10.1 dark under protan/deutan simulation, normal-vision ΔE ≥ 20).
Four light slots are below 3:1 on white; the table view and the focus labels are the relief for that.

**Why not default to `--tp-color-primary`, `secondary`, …:** they are a brand's UI colours, not a categorical
order: nothing checks that neighbours stay apart for colour-blind readers, and `success`/`warning`/`danger` are
status colours, which must never stand in for "series 4". A product maps its brand onto the slots in CSS and
checks the result (§9):

```css
:root {
  --tpc-color-1: var(--tp-color-tertiary-500);
  --tpc-color-2: var(--tp-color-quaternary-500);
}
```

Dark mode is chosen, not flipped: every default is a `light-dark()` pair, so it follows `color-scheme`, and a
product that sets its own slots sets a dark step for each. The canvas engine sees the same values through
`cssValues`. More than eight series are not drawn (a ninth is never a generated or a cycled colour); fold them
into "Other" in the data.

## 7. Formatting

- `currency` → values are integers in the minor unit (`currencyDigits`); everything is divided once at the edge
  into major units, so the scale, the ticks and the formatter see one shape. A count is an amount with no
  decimals: no currency, no unit → whole numbers.
- One `Intl.NumberFormat` for full values (tooltip, focus labels, the table written from `data`) and one with
  `notation: 'compact'` for the value axis (`€10K`).
- A cell's own text wins where it exists (tooltip, focus label), so what the server wrote is what the reader sees;
  values without text (from `data`, or numeric cells) are formatted.
- The locale is `locale`, else the nearest `lang`, else the browser's.

## 8. Accessibility and SSR

- The chart is a `<figure>` named by the caption. The plot is one tab stop: a roving focus over the categories
  (←/→, Home/End), each with an `aria-label` that says all its values ("February 2026: MRR €10,100.00,
  New €900.00"). Focus and hover show the same tooltip, which is `aria-hidden` (the label already says it).
- Hit targets are the category bands, larger than the marks.
- The tooltip is a `<tp-popover mode="manual">` anchored to the active band, so an `overflow: hidden` card
  never clips it; it opens toward the side with room.
- The legend (two or more series) is a swatch and the name in the text colour; identity is never colour alone,
  as every value is in the focus labels and the table.
- The table view is the light-DOM table itself.
- Before the upgrade, and with JavaScript off, the page shows the table; the modules touch no DOM at import time,
  so importing them on a server is safe (as `@telperion/elements` tests). A chart that must keep its height
  before the upgrade can style `tpc-chart:not(:defined)`.
- `prefers-reduced-motion`: v1 has no animation at all.

## 9. A chart-colour check in `@telperion/palette` (proposal)

`ThemePalette.problems` checks text contrast. Chart slots need different checks, and today they are run by
hand. Proposed, as its own change in `@telperion/palette` (with the OKLab and CVD simulation helpers in
`@telperion/js-utils/color`):

```ts
palette.chartProblems(['tertiary-500', 'quaternary-500'], { surface: 'white', pairs: 'adjacent' });
// [] or e.g. [{ scheme: 'dark', check: 'cvd', pair: [0, 1], deltaE: 5.2, minimum: 8 }]
```

- lightness band (OKLCH L 0.43–0.78 light, 0.48–0.70 dark) and chroma floor (C ≥ 0.10);
- colour-blind separation: ΔE (OKLab ×100) ≥ 8 between neighbours (or all pairs, for scatter-like forms) under
  protanopia and deuteranopia (Machado et al. 2009, severity 1);
- normal-vision separation ΔE ≥ 15;
- 3:1 against the surface (a warning: it asks for labels or a table, which these charts have).

paydesk's `palette.spec.ts` (and `@telperion/charts`' own test of its defaults) would call it in both schemes.

## 10. v1, and later

**v1**

| Form | What |
| --- | --- |
| `<tpc-chart kind="line">` | One to eight lines, 2px, round joins, the last point and the active point marked |
| `<tpc-chart kind="area">` | Lines with a faint fill to the baseline (not stacked) |
| `<tpc-chart kind="columns">` | Vertical bars per category, grouped or `stacked`, ≤ 24px wide, 4px rounded data end, 2px gap between neighbours |
| `<tpc-chart kind="bars">` | The same, horizontal: for ranked lists (partners by sales), categories in the table's order |
| `<tpc-sparkline>` | Line or columns, no chrome |
| `<tpc-meter>` | One value in a range |

Both engines for `<tpc-chart>`; the sparkline and the meter are SVG/HTML only. Negative values are drawn below
the baseline (columns grow down from 0). Tests in Vitest browser mode in Chromium, Firefox and WebKit; the
scene builders also in plain Vitest.

**Later**

- A time axis (dates instead of bands), uneven spacing, a scatter form (≤ 3 series, all-pairs palette check).
- Stacked areas, reference lines and annotations, direct labels at line ends instead of a legend.
- The texture fill for forced colours and print; a `forced-colors` mode beyond the table.
- Building the scene in the worker for very large data; Declarative Shadow DOM output for SSR.
- Legend toggling, zoom and brush, small multiples, a docs app with live demos.

## 11. Open questions

1. **Data markup**: the `<table>` as the only declarative source (recommended), or also `<tpc-series name values="…">`
   shorthands for charts that do not want a table in the page?
2. **One element with `kind`**, or one element per form (`<tpc-line-chart>`, `<tpc-column-chart>`, …)?
   Recommended: one `<tpc-chart>` for the axis forms (the same table, a different `kind`), and separate
   `<tpc-sparkline>` and `<tpc-meter>`, whose anatomy is different.
3. **Transferring the canvas**: `@telperion/messenger`'s worker client posts without a transfer list, and an
   `OffscreenCanvas` can only be transferred. Options: (a) add a `transfer` option to `@Request` in messenger
   (`@Request('attach', { transfer: ({ canvas }) => [canvas] })`), useful for any `ImageBitmap`/`ArrayBuffer`
   too; (b) post the one `attach` message by hand and use messenger for the rest. Recommended: (a), as its
   own change in messenger first.
4. **Default colours**: the validated categorical order above (recommended), or the `--tp-color-*` names?
5. **The palette check** (§9): build it now, before or alongside charts, or later?
6. **The tooltip** through `<tp-popover>` (a dependency on `@telperion/elements`), or a plain absolutely
   positioned box inside the chart (clipped by an `overflow: hidden` ancestor)?
