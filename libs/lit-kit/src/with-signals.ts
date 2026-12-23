import { SignalWatcher } from '@lit-labs/signals';
import type { ReactiveElement } from 'lit';

/** When an effect runs, and who disposes it */
export interface SignalEffectOptions {
  /** Run the effect before the element updates instead of after it. Default: `false` */
  readonly beforeUpdate?: boolean;
  /** Keep the effect when the element disconnects, until the returned function is called. Default: `false` */
  readonly manualDispose?: boolean;
}

/** What {@link withSignals} adds to an element */
export interface SignalEffects {
  /**
   * Runs `effect` after the pending update and again whenever a signal it reads changes. The element disposes it
   * on disconnect, so start it in `connectedCallback`.
   *
   * @returns Disposes the effect early; does nothing once it is disposed
   */
  updateEffect(effect: () => void, options?: SignalEffectOptions): () => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ElementConstructor = abstract new (...args: any[]) => ReactiveElement;

/** `Base` with {@link SignalEffects}; statics and the constructor's parameters stay */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithSignals<B extends ElementConstructor> = B & (new (...args: any[]) => SignalEffects);

/**
 * Makes an element class update when a signal read during its update changes, and gives it signal effects.
 *
 * ```ts
 * class OptionElement extends withSignals(ReactiveElement) {}
 * ```
 *
 * It is `SignalWatcher` of `@lit-labs/signals`, with two differences:
 *
 * - Its type can be written into declaration files, so a published library can export classes that extend it. The
 *   original's names an interface that its package does not export.
 * - Effects end the moment the element disconnects. The original waits a microtask and skips it when the element is
 *   back by then, so an element moved within the document keeps its old effects next to those that its
 *   `connectedCallback` starts again. Its dispose function also throws once the element has disconnected.
 *
 * For `LitElement` itself use `SignalLitElement`.
 *
 * @param Base The element class; apply it once in a class hierarchy
 */
export function withSignals<B extends ElementConstructor>(Base: B): WithSignals<B> {
  class SignalElement extends SignalWatcher(Base as unknown as new () => ReactiveElement) {
    /** The original's watcher, while there is one */
    declare _watcher?: unknown;

    /** The running effects by their dispose function, with whether the element disposes them */
    readonly #effects = new Map<() => void, boolean>();

    override updateEffect(effect: () => void, options?: SignalEffectOptions): () => void {
      const dispose = super.updateEffect(effect, options);

      this.#effects.set(dispose, !options?.manualDispose);

      return () => this.#dispose(dispose);
    }

    override disconnectedCallback(): void {
      super.disconnectedCallback();
      [...this.#effects].filter(([, automatic]) => automatic).forEach(([dispose]) => this.#dispose(dispose));
    }

    #dispose(dispose: () => void): void {
      // Disposing one effect of a disconnected element makes the original drop its watcher and all the others
      if (this.#effects.delete(dispose) && this._watcher) dispose();
    }
  }

  return SignalElement as unknown as WithSignals<B>;
}
