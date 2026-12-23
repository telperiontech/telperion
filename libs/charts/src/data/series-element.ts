import { signal } from '@lit-labs/signals';
import { css, ReactiveElement } from 'lit';
import { property } from 'lit/decorators.js';

import { define } from '../utils/define';
import { ResolvedColors } from '../utils/resolved-colors';
import { latest, type Readable } from '../utils/latest';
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

  readonly #name = signal('');
  readonly #key = signal<string | null>(null);
  readonly #values = signal<readonly ChartValue[]>([]);
  readonly #color = signal<Readable<string>>({ get: () => 'transparent' });
  #connection?: AbortController;

  /** The name in the legend, the tooltip and the focus label */
  @property()
  get name(): string {
    return this.#name.get();
  }
  set name(value: string | null | undefined) {
    this.#name.set(value ?? '');
  }

  /** A stable identity. Default: `name` */
  @property()
  get key(): string {
    return this.#key.get() ?? this.name;
  }
  set key(value: string | null | undefined) {
    this.#key.set(value ?? null);
  }

  /** One value per category, `null` for a gap; replace the array to change it, never mutate it */
  @property({ attribute: 'values', converter: { fromAttribute: parseValues, toAttribute: formatValues } })
  get values(): readonly ChartValue[] {
    return this.#values.get();
  }
  set values(value: readonly ChartValue[] | null | undefined) {
    this.#values.set(value ?? []);
  }

  /** The resolved `--tpc-series-color` (e.g. `oklab(…)`), following theme and `color-scheme` changes */
  get color(): string {
    return this.#color.get().get();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#connection = new AbortController();

    const colors = ResolvedColors.observe(this.renderRoot as ShadowRoot, ['--tpc-series-color'], { signal: this.#connection.signal });

    this.#color.set(latest(SeriesElement.#pick(colors), 'transparent'));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#connection?.abort();
  }

  static async *#pick(values: AsyncIterable<Readonly<Record<'--tpc-series-color', string>>>): AsyncGenerator<string> {
    for await (const value of values) yield value['--tpc-series-color'];
  }
}

define('tpc-series', SeriesElement);
