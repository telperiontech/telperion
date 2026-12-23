import { signal } from '@lit-labs/signals';
import { ObserveController } from '@telperion/lit-kit/observe-controller';
import { signalProperty } from '@telperion/lit-kit/signal-property';
import { css, ReactiveElement } from 'lit';
import { property } from 'lit/decorators.js';
import { from, map } from 'rxjs';

import { define } from '../utils/define';
import { ResolvedColors } from '../utils/resolved-colors';
import { type ChartValue, formatValues, parseValues } from './values';

declare global {
  interface HTMLElementTagNameMap {
    /**
     * One series of a chart: one value per `<tpc-category>`, in their order.
     *
     * Its colour is the CSS custom property `--tpc-series-color` on it. Without one, the Nth series takes
     * `--tpc-series-default-color-N`, which defaults to the library palette's `--tpc-default-color-N`.
     *
     * @element tpc-series
     * @attr name - The name in the legend, the tooltip and the focus label
     * @attr values - One value per category, separated by spaces or commas; `-` is a gap. In the minor unit for money
     * @attr key - A stable identity. Default: `name`
     * @cssprop --tpc-series-color - The series' colour
     */
    'tpc-series': SeriesElement;
  }
}

/** `<tpc-series>`: a series of a chart, read by the chart through signals */
export class SeriesElement extends ReactiveElement {
  /** Rendered (so the colour probe inside runs its transitions), but never visible: the chart hides its children */
  static override styles = css`
    :host {
      display: block;
    }
  `;

  readonly #key = signal<string | null>(null);
  readonly #color = new ObserveController(
    this,
    signal => from(ResolvedColors.observe(this.renderRoot as ShadowRoot, ['--tpc-series-color'], { signal })).pipe(map(values => values['--tpc-series-color'])),
    'transparent',
  );

  /** The name in the legend, the tooltip and the focus label */
  @signalProperty<string>({ normalize: value => value ?? '' })
  name: string = '';

  /** A stable identity. Default: `name` */
  @property()
  get key(): string {
    return this.#key.get() ?? this.name;
  }
  set key(value: string | null | undefined) {
    this.#key.set(value ?? null);
  }

  /** One value per category, `null` for a gap; replace the array to change it, never mutate it */
  @signalProperty<readonly ChartValue[]>({ attribute: 'values', converter: { fromAttribute: parseValues, toAttribute: formatValues }, normalize: value => value ?? [] })
  values: readonly ChartValue[] = [];

  /** The resolved `--tpc-series-color` (e.g. `oklab(…)`), following theme and `color-scheme` changes */
  get color(): string {
    return this.#color.get();
  }
}

define('tpc-series', SeriesElement);
