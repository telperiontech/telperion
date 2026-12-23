import { signal } from '@lit-labs/signals';
import { ReactiveElement } from 'lit';
import { property } from 'lit/decorators.js';

import { define } from '../utils/define';

declare global {
  interface HTMLElementTagNameMap {
    /**
     * One category of a chart: a month, a partner. Its position among the chart's `<tpc-category>` children is
     * its position on the category axis.
     *
     * @element tpc-category
     * @attr label - The short name on the axis
     * @attr long-label - The full name in the tooltip and the focus label. Default: `label`
     * @attr key - A stable identity, e.g. an id. Default: `label`
     */
    'tpc-category': CategoryElement;
  }
}

/** `<tpc-category>`: a category of a chart, read by the chart through signals */
export class CategoryElement extends ReactiveElement {
  readonly #label = signal('');
  readonly #longLabel = signal<string | null>(null);
  readonly #key = signal<string | null>(null);

  /** The short name on the axis */
  @property()
  get label(): string {
    return this.#label.get();
  }
  set label(value: string | null | undefined) {
    this.#label.set(value ?? '');
  }

  /** The full name in the tooltip and the focus label. Default: `label` */
  @property({ attribute: 'long-label' })
  get longLabel(): string {
    return this.#longLabel.get() ?? this.label;
  }
  set longLabel(value: string | null | undefined) {
    this.#longLabel.set(value ?? null);
  }

  /** A stable identity. Default: `label` */
  @property()
  get key(): string {
    return this.#key.get() ?? this.label;
  }
  set key(value: string | null | undefined) {
    this.#key.set(value ?? null);
  }

  protected override createRenderRoot(): HTMLElement {
    return this;
  }
}

define('tpc-category', CategoryElement);
