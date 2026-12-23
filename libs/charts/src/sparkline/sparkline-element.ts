import { computed } from '@lit-labs/signals';
import { elementSize } from '@telperion/dom-utils/element/element-size';
import { ObserveController } from '@telperion/lit-kit/observe-controller';
import { SignalLitElement } from '@telperion/lit-kit/signal-lit-element';
import { signalProperty } from '@telperion/lit-kit/signal-property';
import { css, html, type TemplateResult } from 'lit';
import { query } from 'lit/decorators.js';
import { from, switchMap } from 'rxjs';

import { type ChartValue, formatValues, parseValues } from '../data/values';
import { SvgEngine } from '../engine/svg-engine';
import { ValueFormat } from '../model/value-format';
import type { SceneSize } from '../scene/scene';
import { type SparklineKind, SparklineScene } from '../scene/sparkline-scene';
import { ChartDefaults } from '../styles/chart-defaults';
import { define } from '../utils/define';
import { ResolvedColors } from '../utils/resolved-colors';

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

  readonly #size = new ObserveController<SceneSize>(
    this,
    signal => from(this.updateComplete).pipe(switchMap(() => elementSize(this.plot, { signal, box: 'content-box' }))),
    { width: 0, height: 0 },
  );
  readonly #colors = new ObserveController<Partial<Record<string, string>>>(this, signal => ResolvedColors.observe(this.renderRoot as ShadowRoot, SparklineElement.#NAMES, { signal }), {});

  @query('.plot') private readonly plot!: HTMLElement;

  /** The values; replace the array to change it */
  @signalProperty<readonly ChartValue[]>({ converter: { fromAttribute: parseValues, toAttribute: formatValues }, normalize: value => value ?? [] })
  values: readonly ChartValue[] = [];

  /** `line` or `columns` */
  @signalProperty<SparklineKind>({ normalize: value => (value === 'columns' ? 'columns' : 'line') })
  kind: SparklineKind = 'line';

  /** What it shows */
  @signalProperty<string>({ normalize: value => value ?? '' })
  label: string = '';

  @signalProperty()
  currency: string | null = null;

  @signalProperty()
  unit: string | null = null;

  @signalProperty()
  locale: string | null = null;

  readonly #format = computed(() => new ValueFormat({ currency: this.currency, unit: this.unit, locale: this.locale ?? this.closest('[lang]')?.getAttribute('lang') }));
  readonly #major = computed(() => this.values.map(value => (value === null ? null : this.#format.get().major(value))));

  /** "Signups, last 5 weeks: lowest 12, highest 21, last 21" */
  readonly #description = computed(() => {
    const values = this.#major.get().filter((value): value is number => value !== null);
    const format = this.#format.get();
    const facts = values.length === 0 ? [] : [`lowest ${format.full(Math.min(...values))}`, `highest ${format.full(Math.max(...values))}`, `last ${format.full(values[values.length - 1] ?? 0)}`];

    return [this.label, facts.join(', ')].filter(Boolean).join(': ');
  });

  override connectedCallback(): void {
    // Before the colours are read, which starts when the element connects
    ChartDefaults.adopt();
    super.connectedCallback();
  }

  protected override render(): TemplateResult {
    const colors = this.#colors.get();
    const scene = SparklineScene.build(this.#major.get(), this.#size.get(), this.kind);

    return html`<div class="plot" role="img" aria-label=${this.#description.get()}>
      ${SvgEngine.render(scene, { series: { [SparklineScene.SERIES]: colors['--tpc-c-color'] ?? 'transparent' }, grid: 'transparent', zero: 'transparent', surface: colors['--tpc-c-surface'] ?? 'transparent' })}
    </div>`;
  }
}

define('tpc-sparkline', SparklineElement);
