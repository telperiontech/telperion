import { computed, signal } from '@lit-labs/signals';
import { elementSize } from '@telperion/dom-utils/element/element-size';
import { css, html, type TemplateResult } from 'lit';
import { property, query } from 'lit/decorators.js';

import { type ChartValue, formatValues, parseValues } from '../data/values';
import { SvgEngine } from '../engine/svg-engine';
import { ValueFormat } from '../model/value-format';
import type { SceneSize } from '../scene/scene';
import { type SparklineKind, SparklineScene } from '../scene/sparkline-scene';
import { ChartDefaults } from '../styles/chart-defaults';
import { define } from '../utils/define';
import { ResolvedColors } from '../utils/resolved-colors';
import { latest, type Readable } from '../utils/latest';
import { SignalLitElement } from '../utils/signal-element';

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A word-sized trend for a table cell or a stat tile: no axes, legend or tooltip; the last point marked.
     * Its text content shows until it upgrades.
     *
     * @element tpc-sparkline
     * @attr values - The values, separated by spaces or commas; `-` is a gap
     * @attr kind - `line` (default) or `columns`
     * @attr label - What it shows; its accessible name adds the lowest, highest and last value
     * @attr currency - ISO 4217: values are money in its minor unit
     * @attr unit - An `Intl` unit for the values
     * @attr locale - BCP 47. Default: the nearest `lang`, else the browser's
     * @cssprop --tpc-sparkline-color - Its colour. Default: `--tpc-series-default-color-1`
     */
    'tpc-sparkline': SparklineElement;
  }
}

/** `<tpc-sparkline>`: a word-sized trend */
export class SparklineElement extends SignalLitElement {
  static override styles = css`
    :host {
      display: inline-block;
      inline-size: 5em;
      block-size: 1em;
      vertical-align: middle;
      --tpc-c-color: var(--tpc-sparkline-color, var(--tpc-series-default-color-1));
      --tpc-c-surface: var(--tpc-surface, Canvas);
    }

    .plot {
      position: relative;
      inline-size: 100%;
      block-size: 100%;
    }

    .engine {
      position: absolute;
      inset: 0;
      overflow: visible;
    }
  `;

  static readonly #NAMES = ['--tpc-c-color', '--tpc-c-surface'] as const;

  readonly #values = signal<readonly ChartValue[]>([]);
  readonly #kind = signal<SparklineKind>('line');
  readonly #label = signal('');
  readonly #currency = signal<string | null>(null);
  readonly #unit = signal<string | null>(null);
  readonly #locale = signal<string | null>(null);
  readonly #size = signal<Readable<SceneSize>>({ get: () => ({ width: 0, height: 0 }) });
  readonly #colors = signal<Readable<Partial<Record<string, string>>>>({ get: () => ({}) });
  #connection?: AbortController;

  @query('.plot') private readonly plot!: HTMLElement;

  /** The values; replace the array to change it */
  @property({ converter: { fromAttribute: parseValues, toAttribute: formatValues } })
  get values(): readonly ChartValue[] {
    return this.#values.get();
  }
  set values(value: readonly ChartValue[] | null | undefined) {
    this.#values.set(value ?? []);
  }

  /** `line` or `columns` */
  @property()
  get kind(): SparklineKind {
    return this.#kind.get();
  }
  set kind(value: string | null | undefined) {
    this.#kind.set(value === 'columns' ? 'columns' : 'line');
  }

  /** What it shows */
  @property()
  get label(): string {
    return this.#label.get();
  }
  set label(value: string | null | undefined) {
    this.#label.set(value ?? '');
  }

  @property()
  get currency(): string | null {
    return this.#currency.get();
  }
  set currency(value: string | null) {
    this.#currency.set(value);
  }

  @property()
  get unit(): string | null {
    return this.#unit.get();
  }
  set unit(value: string | null) {
    this.#unit.set(value);
  }

  @property()
  get locale(): string | null {
    return this.#locale.get();
  }
  set locale(value: string | null) {
    this.#locale.set(value);
  }

  readonly #format = computed(() => new ValueFormat({ currency: this.#currency.get(), unit: this.#unit.get(), locale: this.#locale.get() ?? this.closest('[lang]')?.getAttribute('lang') }));
  readonly #major = computed(() => this.#values.get().map(value => (value === null ? null : this.#format.get().major(value))));

  /** "Signups, last 5 weeks: lowest 12, highest 21, last 21" */
  readonly #description = computed(() => {
    const values = this.#major.get().filter((value): value is number => value !== null);
    const format = this.#format.get();
    const facts = values.length === 0 ? [] : [`lowest ${format.full(Math.min(...values))}`, `highest ${format.full(Math.max(...values))}`, `last ${format.full(values[values.length - 1] ?? 0)}`];

    return [this.#label.get(), facts.join(', ')].filter(Boolean).join(': ');
  });

  override connectedCallback(): void {
    super.connectedCallback();
    ChartDefaults.adopt();
    this.#connection = new AbortController();

    const { signal: ended } = this.#connection;

    this.#colors.set(latest<Partial<Record<string, string>>>(ResolvedColors.observe(this.renderRoot as ShadowRoot, SparklineElement.#NAMES, { signal: ended }), {}));
    void this.updateComplete.then(() => this.#size.set(latest(elementSize(this.plot, { signal: ended, box: 'content-box' }), { width: 0, height: 0 })));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#connection?.abort();
  }

  protected override render(): TemplateResult {
    const colors = this.#colors.get().get();
    const scene = SparklineScene.build(this.#major.get(), this.#size.get().get(), this.#kind.get());

    return html`<div class="plot" role="img" aria-label=${this.#description.get()}>
      ${SvgEngine.render(scene, { series: { [SparklineScene.SERIES]: colors['--tpc-c-color'] ?? 'transparent' }, grid: 'transparent', zero: 'transparent', surface: colors['--tpc-c-surface'] ?? 'transparent' })}
    </div>`;
  }
}

define('tpc-sparkline', SparklineElement);
