import { LitElement } from 'lit';

import { withSignals } from './with-signals';

/**
 * A `LitElement` that updates when a signal read in its `render` changes, and runs signal effects.
 *
 * ```ts
 * const count = signal(0);
 *
 * class CounterElement extends SignalLitElement {
 *   protected override render() {
 *     return html`${count.get()}`;
 *   }
 * }
 * ```
 */
export class SignalLitElement extends withSignals(LitElement) {}
