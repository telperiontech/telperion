import { computed } from '@lit-labs/signals';
import { SignalLitElement } from '@telperion/lit-kit/signal-lit-element';
import { signalProperty } from '@telperion/lit-kit/signal-property';
import { css, html, type TemplateResult } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

import { ValueFormat } from '../model/value-format';
import { ChartDefaults } from '../styles/chart-defaults';
import { define } from '../utils/define';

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


  @signalProperty({ type: Number, normalize: value => (Number.isFinite(value) ? value! : 0) })
  value: number = 0;

  @signalProperty({ type: Number, normalize: value => (Number.isFinite(value) ? value! : 0) })
  min: number = 0;

  @signalProperty({ type: Number, normalize: value => (Number.isFinite(value) ? value! : 1) })
  max: number = 1;

  @signalProperty()
  label: string | null = null;

  @signalProperty()
  currency: string | null = null;

  @signalProperty()
  unit: string | null = null;

  @signalProperty()
  locale: string | null = null;

  readonly #format = computed(() => new ValueFormat({ currency: this.currency, unit: this.unit, locale: this.locale ?? this.closest('[lang]')?.getAttribute('lang') }));

  /** The share of the range filled, `0`–`1` */
  readonly #share = computed(() => {
    const [min, max] = [this.min, this.max];

    return max > min ? Math.min(1, Math.max(0, (this.value - min) / (max - min))) : 0;
  });

  override connectedCallback(): void {
    super.connectedCallback();
    ChartDefaults.adopt();
  }

  protected override render(): TemplateResult {
    const format = this.#format.get();
    const text = format.full(format.major(this.value));

    return html`<div
      class="meter"
      role="meter"
      aria-label=${this.label ?? ''}
      aria-valuemin=${this.min}
      aria-valuemax=${this.max}
      aria-valuenow=${this.value}
      aria-valuetext=${text}
    >
      <div class="track"><div class="fill" style=${styleMap({ inlineSize: `${this.#share.get() * 100}%` })}></div></div>
      <span class="text" aria-hidden="true">${text}</span>
    </div>`;
  }
}

define('tpc-meter', MeterElement);
