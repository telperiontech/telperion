import '@telperion/elements/popover';

import { computed, signal } from '@lit-labs/signals';
import { elementSize } from '@telperion/dom-utils/element/element-size';
import { PopoverElement } from '@telperion/elements/popover';
import { uniqueId } from '@telperion/js-utils/unique-id';
import { html, nothing, svg, type TemplateResult } from 'lit';
import { property, query } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';

import { CategoryElement } from '../data/category-element';
import { SeriesElement } from '../data/series-element';
import { SeriesStyle, type TpcSeriesStyle } from '../data/series-style';
import type { ChartValue } from '../data/values';
import type { SceneColors } from '../engine/scene-colors';
import { type Surface, Surfaces } from '../engine/surface';
import { type ChartModel, ChartModels } from '../model/chart-model';
import { MarkRules, type Scene, type SceneSize } from '../scene/scene';
import { ChartDefaults } from '../styles/chart-defaults';
import { ResolvedColors } from '../utils/resolved-colors';
import { latest, type Readable } from '../utils/latest';
import { SignalLitElement } from '../utils/signal-element';
import { chartStyles } from './chart-styles';

/** A category for the JS API: `chart.categories = [...]` */
export interface ChartCategoryInput {
  readonly label: string;
  readonly longLabel?: string;
  readonly key?: string;
}

/** A series for the JS API: `chart.series = [...]` */
export interface ChartSeriesInput {
  readonly name: string;
  readonly values: readonly ChartValue[];
  readonly key?: string;
  /** Written as the series' inline CSS custom properties: `{ color }` → `--tpc-series-color` */
  readonly style?: TpcSeriesStyle;
}

/**
 * The shared element of the axis charts (`<tpc-columns>`, `<tpc-bars>`, `<tpc-line>`, `<tpc-area>`): children and
 * attributes → model → scene → engine, in one flow of signals. The JS API writes the children, so it joins the
 * same flow.
 */
export abstract class AxisChartElement extends SignalLitElement {
  static override styles = [PopoverElement.styles, chartStyles];

  /** The chrome colours the engines need, resolved from the shadow styles */
  static readonly #CHROME = ['--tpc-c-grid', '--tpc-c-zero', '--tpc-c-surface'] as const;

  /** Arrow keys move the focus this many categories */
  static readonly #KEYS: Readonly<Record<string, (index: number, count: number) => number>> = {
    ArrowRight: index => index + 1,
    ArrowDown: index => index + 1,
    ArrowLeft: index => index - 1,
    ArrowUp: index => index - 1,
    Home: () => 0,
    End: (_, count) => count - 1,
  };

  readonly #id = uniqueId('tpc-chart');
  readonly #label = signal<string | null>(null);
  readonly #currency = signal<string | null>(null);
  readonly #unit = signal<string | null>(null);
  readonly #locale = signal<string | null>(null);
  readonly #stacked = signal(false);

  /** The light-DOM children, as the slot assigns them */
  readonly #children = signal<readonly Element[]>([]);
  readonly #size = signal<Readable<SceneSize>>({ get: () => ({ width: 0, height: 0 }) });
  readonly #chrome = signal<Readable<Partial<Record<string, string>>>>({ get: () => ({}) });
  readonly #surface = signal<Surface | null>(null);
  readonly #hover = signal<number | null>(null);
  readonly #focus = signal<number | null>(null);
  /** The category that holds the tab stop */
  readonly #roving = signal(0);
  #connection?: AbortController;

  /** The plot, measured for the scene */
  @query('.plot') private readonly plot!: HTMLElement;

  /** The accessible name of the chart */
  @property()
  get label(): string | null {
    return this.#label.get();
  }
  set label(value: string | null) {
    this.#label.set(value);
  }

  /** ISO 4217: values are money in this currency's minor unit */
  @property()
  get currency(): string | null {
    return this.#currency.get();
  }
  set currency(value: string | null) {
    this.#currency.set(value);
  }

  /** An `Intl` unit for the values (`percent`, …) */
  @property()
  get unit(): string | null {
    return this.#unit.get();
  }
  set unit(value: string | null) {
    this.#unit.set(value);
  }

  /** BCP 47; default the nearest `lang`, else the browser's */
  @property()
  get locale(): string | null {
    return this.#locale.get();
  }
  set locale(value: string | null) {
    this.#locale.set(value);
  }

  /** `<tpc-columns>`, `<tpc-bars>`: stack the series instead of grouping them */
  @property({ type: Boolean })
  get stacked(): boolean {
    return this.#stacked.get();
  }
  set stacked(value: boolean) {
    this.#stacked.set(value);
  }

  /** `svg` (default) or `canvas`, drawn off the main thread. Read when the chart connects */
  @property({ reflect: true })
  engine: string = 'svg';

  /** The categories, read from the `<tpc-category>` children; setting it creates, updates and removes them */
  get categories(): ChartCategoryInput[] {
    return AxisChartElement.#childrenOf(this, CategoryElement).map(({ key, label, longLabel }) => ({ key, label, longLabel }));
  }
  set categories(items: readonly ChartCategoryInput[]) {
    AxisChartElement.#reconcile(this, 'tpc-category', items, item => item.key ?? item.label, (element: CategoryElement, item) => {
      element.label = item.label;
      element.longLabel = item.longLabel ?? null;
      element.key = item.key ?? null;
    });
  }

  /** The series, read from the `<tpc-series>` children; setting it creates, updates and removes them */
  get series(): ChartSeriesInput[] {
    return AxisChartElement.#childrenOf(this, SeriesElement).map(element => ({ key: element.key, name: element.name, values: element.values, style: SeriesStyle.read(element) }));
  }
  set series(items: readonly ChartSeriesInput[]) {
    AxisChartElement.#reconcile(this, 'tpc-series', items, item => item.key ?? item.name, (element: SeriesElement, item) => {
      element.name = item.name;
      element.key = item.key ?? null;
      element.values = item.values;
      SeriesStyle.write(element, item.style);
    });
  }

  /** The form's scene: columns, bars, lines or areas */
  protected abstract build(model: ChartModel, size: SceneSize): Scene;

  /** Draws the active category's crosshair and points (lines and areas) */
  protected crosshair = false;

  readonly #categoryElements = computed(() => this.#children.get().filter((child): child is CategoryElement => child instanceof CategoryElement));
  readonly #seriesElements = computed(() => this.#children.get().filter((child): child is SeriesElement => child instanceof SeriesElement));

  readonly #model = computed(() =>
    ChartModels.from({
      categories: this.#categoryElements.get().map(({ key, label, longLabel }) => ({ key, label, longLabel })),
      series: this.#seriesElements.get().map(({ key, name, values }) => ({ key, name, values })),
      currency: this.#currency.get(),
      unit: this.#unit.get(),
      locale: this.#locale.get() ?? this.closest('[lang]')?.getAttribute('lang'),
      stacked: this.#stacked.get(),
    }),
  );

  readonly #scene = computed(() => this.build(this.#model.get(), this.#size.get().get()));

  readonly #colors = computed<SceneColors>(() => {
    const chrome = this.#chrome.get().get();

    return {
      series: Object.fromEntries(this.#seriesElements.get().map(element => [element.key, element.color])),
      grid: chrome['--tpc-c-grid'] ?? 'transparent',
      zero: chrome['--tpc-c-zero'] ?? 'transparent',
      surface: chrome['--tpc-c-surface'] ?? 'transparent',
    };
  });

  /** The category the tooltip shows: hovered, else focused */
  readonly #active = computed(() => this.#hover.get() ?? this.#focus.get());

  override connectedCallback(): void {
    super.connectedCallback();
    ChartDefaults.adopt();
    this.#connection = new AbortController();

    const { signal: ended } = this.#connection;

    this.#surface.set(Surfaces.create(this.engine, this.#id, ended));
    this.#chrome.set(latest<Partial<Record<string, string>>>(ResolvedColors.observe(this.renderRoot as ShadowRoot, AxisChartElement.#CHROME, { signal: ended }), {}));
    void this.updateComplete.then(() => this.#size.set(latest(elementSize(this.plot, { signal: ended, box: 'content-box' }), { width: 0, height: 0 })));
    this.updateEffect(() => this.#surface.get()?.draw(this.#scene.get(), this.#colors.get()));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#connection?.abort();
  }

  protected override render(): TemplateResult {
    const scene = this.#scene.get();
    const model = this.#model.get();
    const colors = this.#colors.get();
    const active = this.#active.get();

    return html`
      <div
        class="chart ${scene.orientation}"
        role="figure"
        aria-label=${this.#label.get() ?? nothing}
        style=${styleMap({ '--tpc-c-count': String(Math.max(1, scene.categories.length)) })}
      >
        ${scene.legend.length > 0
          ? html`<ul class="legend">
              ${scene.legend.map(({ key, name }) => html`<li><span class="swatch" style=${styleMap({ background: colors.series[key] ?? 'transparent' })}></span>${name}</li>`)}
            </ul>`
          : nothing}
        <div class="labels value-labels" aria-hidden="true">
          ${scene.ticks.map(({ position, label }) => html`<span style=${styleMap({ '--at': `${position}px` })}>${label}</span>`)}
        </div>
        <div class="plot">
          ${this.#surface.get()?.template(scene, colors) ?? nothing}
          ${this.#overlay(scene, colors, active)}
          ${scene.categories.map((band, index) => this.#target(model, scene, band, index))}
        </div>
        <div class="labels category-labels" aria-hidden="true">
          ${scene.categories
            .filter(({ labelled }) => labelled)
            .map(({ center, label }) => html`<span style=${styleMap({ '--at': `${center}px` })}>${label}</span>`)}
        </div>
        <tp-popover class="tooltip" mode="manual" trigger="manual" aria-hidden="true" target=${`[data-index="${active ?? 0}"]`} ?open=${active !== null}>
          ${active === null ? nothing : this.#tooltip(model, colors, active)}
        </tp-popover>
        <div class="data"><slot @slotchange=${this.#assign}></slot></div>
      </div>
    `;
  }

  /** One focus and hit target per category, the whole step wide */
  #target(model: ChartModel, scene: Scene, band: Scene['categories'][number], index: number): TemplateResult {
    const along = band.center - band.step / 2;
    const box = {
      vertical: { left: `${along}px`, top: '0', width: `${band.step}px`, height: '100%' },
      horizontal: { left: '0', top: `${along}px`, width: '100%', height: `${band.step}px` },
    }[scene.orientation];

    return html`<div
      class="target"
      role="img"
      data-index=${index}
      tabindex=${index === Math.min(this.#roving.get(), scene.categories.length - 1) ? 0 : -1}
      aria-label=${ChartModels.describe(model, index)}
      style=${styleMap(box)}
      @pointerenter=${() => this.#hover.set(index)}
      @pointerleave=${() => this.#hover.set(null)}
      @focus=${() => (this.#focus.set(index), this.#roving.set(index))}
      @blur=${() => this.#focus.set(null)}
      @keydown=${(event: KeyboardEvent) => this.#move(event, index, scene.categories.length)}
    ></div>`;
  }

  /** The tooltip of a category: its long label, then every series' name and full value */
  #tooltip(model: ChartModel, colors: SceneColors, index: number): TemplateResult {
    return html`
      <p class="heading">${model.categories[index]?.longLabel ?? ''}</p>
      ${model.series.map(
        ({ key, name, values }) => html`<div class="row">
          <span class="swatch" style=${styleMap({ background: colors.series[key] ?? 'transparent' })}></span>
          <span>${name}</span>
          <span class="value">${ChartModels.text(model, values[index] ?? null)}</span>
        </div>`,
      )}
    `;
  }

  /** The crosshair and the active points of lines and areas */
  #overlay(scene: Scene, colors: SceneColors, active: number | null): unknown {
    const band = active === null || !this.crosshair ? undefined : scene.categories[active];
    const points = scene.marks.flatMap(mark => (band && mark.type === 'line' && Number.isFinite(mark.points[active! * 2 + 1]) ? [{ series: mark.series, x: band.center, y: mark.points[active! * 2 + 1] ?? 0 }] : []));

    return band
      ? svg`<svg class="overlay" aria-hidden="true">
          <line x1=${band.center} x2=${band.center} y1="0" y2=${scene.height} stroke=${colors.zero} stroke-width="1" />
          ${points.map(({ series, x, y }) => svg`<circle cx=${x} cy=${y} r=${MarkRules.DOT} fill=${colors.series[series] ?? 'transparent'} stroke=${colors.surface} stroke-width=${MarkRules.RING * 2} paint-order="stroke" />`)}
        </svg>`
      : nothing;
  }

  /** Arrow keys, Home and End move the tab stop and the focus */
  #move(event: KeyboardEvent, index: number, count: number): void {
    const next = AxisChartElement.#KEYS[event.key]?.(index, count);

    if (next === undefined) return;
    event.preventDefault();
    this.#roving.set(Math.max(0, Math.min(count - 1, next)));
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(`[data-index="${this.#roving.get()}"]`)?.focus());
  }

  #assign = (event: Event): void => {
    this.#children.set((event.target as HTMLSlotElement).assignedElements());
  };

  /** The children of one type, as they are now (the slot reports changes a task later) */
  static #childrenOf<E extends Element>(host: Element, type: abstract new () => E): E[] {
    return [...host.children].filter((child): child is E => child instanceof type);
  }

  /** Makes `host`'s children of `tag` match `items`, by key and in their order */
  static #reconcile<E extends HTMLElement, I>(host: HTMLElement, tag: string, items: readonly I[], keyOf: (item: I) => string, apply: (element: E, item: I) => void): void {
    const existing = new Map([...host.children].filter(child => child.localName === tag).map(child => [(child as unknown as { key: string }).key, child as E]));

    items.forEach(item => {
      const element = existing.get(keyOf(item)) ?? (host.ownerDocument.createElement(tag) as E);

      existing.delete(keyOf(item));
      apply(element, item);
      host.append(element);
    });
    existing.forEach(element => element.remove());
  }
}
