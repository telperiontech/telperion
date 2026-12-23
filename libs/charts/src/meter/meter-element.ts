import { computed, signal } from '@lit-labs/signals';
import { css, html, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';

import { ValueFormat } from '../model/value-format';
import { ChartDefaults } from '../styles/chart-defaults';
import { define } from '../utils/define';
import { SignalLitElement } from '../utils/signal-element';

declare global {
  interface HTMLElementTagNameMap {
    /**
     * One value against a range: a quota, a progress, a share. A track and a fill with a rounded data end, the
     * value as text beside it. Its text content shows until it upgrades.
     *
     * @element tpc-meter
     * @attr value - The value (minor units for money)
     * @attr min - The low end. Default `0`
     * @attr max - The high end. Default `1`
     * @attr label - Its accessible name
     * @attr currency - ISO 4217: values are money in its minor unit
     * @attr unit - An `Intl` unit for the values
     * @attr locale - BCP 47. Default: the nearest `lang`, else the browser's
     * @cssprop --tpc-meter-color - The fill. Default: `--tpc-series-default-color-1`
     * @cssprop --tpc-grid - The track
     */
    'tpc-meter': MeterElement;
  }
}

/** `<tpc-meter>`: one value in a range */
export class MeterElement extends SignalLitElement {
  static override styles = css`
    :host {
      display: block;
    }

    .meter {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .track {
      flex: 1;
      block-size: 0.5rem;
      background: var(--tpc-grid, color-mix(in oklab, currentColor 12%, transparent));
    }

    .fill {
      block-size: 100%;
      background: var(--tpc-meter-color, var(--tpc-series-default-color-1));
      border-start-end-radius: 4px;
      border-end-end-radius: 4px;
    }

    .text {
      color: var(--tpc-text, currentColor);
      font-variant-numeric: tabular-nums;
    }
  `;

  readonly #value = signal(0);
  readonly #min = signal(0);
  readonly #max = signal(1);
  readonly #label = signal<string | null>(null);
  readonly #currency = signal<string | null>(null);
  readonly #unit = signal<string | null>(null);
  readonly #locale = signal<string | null>(null);

  @property({ type: Number })
  get value(): number {
    return this.#value.get();
  }
  set value(value: number) {
    this.#value.set(Number.isFinite(value) ? value : 0);
  }

  @property({ type: Number })
  get min(): number {
    return this.#min.get();
  }
  set min(value: number) {
    this.#min.set(Number.isFinite(value) ? value : 0);
  }

  @property({ type: Number })
  get max(): number {
    return this.#max.get();
  }
  set max(value: number) {
    this.#max.set(Number.isFinite(value) ? value : 1);
  }

  @property()
  get label(): string | null {
    return this.#label.get();
  }
  set label(value: string | null) {
    this.#label.set(value);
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

  /** The share of the range filled, `0`–`1` */
  readonly #share = computed(() => {
    const [min, max] = [this.#min.get(), this.#max.get()];

    return max > min ? Math.min(1, Math.max(0, (this.#value.get() - min) / (max - min))) : 0;
  });

  override connectedCallback(): void {
    super.connectedCallback();
    ChartDefaults.adopt();
  }

  protected override render(): TemplateResult {
    const format = this.#format.get();
    const text = format.full(format.major(this.#value.get()));

    return html`<div
      class="meter"
      role="meter"
      aria-label=${this.#label.get() ?? ''}
      aria-valuemin=${this.#min.get()}
      aria-valuemax=${this.#max.get()}
      aria-valuenow=${this.#value.get()}
      aria-valuetext=${text}
    >
      <div class="track"><div class="fill" style=${styleMap({ inlineSize: `${this.#share.get() * 100}%` })}></div></div>
      <span class="text" aria-hidden="true">${text}</span>
    </div>`;
  }
}

define('tpc-meter', MeterElement);
