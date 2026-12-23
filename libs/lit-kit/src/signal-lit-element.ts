import { SignalWatcher } from '@lit-labs/signals';
import { LitElement } from 'lit';

/** When an effect runs, and who disposes it */
export interface SignalEffectOptions {
  /** Run the effect before the element updates instead of after it. Default: `false` */
  readonly beforeUpdate?: boolean;
  /** Keep the effect when the element disconnects, until the returned function is called. Default: `false` */
  readonly manualDispose?: boolean;
}

/** What `SignalWatcher` adds to an element */
export interface SignalEffects {
  /**
   * Runs `effect` now (after the pending update) and again whenever a signal it reads changes. The element
   * disposes it on disconnect, so start it in `connectedCallback`.
   *
   * @returns Disposes the effect early
   */
  updateEffect(effect: () => void, options?: SignalEffectOptions): () => void;
}

/**
 * A `LitElement` that updates when a signal read in its `render` changes, and runs signal effects.
 *
 * It is `SignalWatcher(LitElement)` of `@lit-labs/signals` with a type of its own. The mixin's type names an
 * interface the package does not export, so an element class exported from a library that builds declaration
 * files cannot extend the mixin's result directly.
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
export const SignalLitElement = SignalWatcher(LitElement) as unknown as Omit<typeof LitElement, 'prototype'> & (new () => LitElement & SignalEffects);

/** An instance of {@link SignalLitElement} */
export type SignalLitElement = LitElement & SignalEffects;
