import { SignalWatcher } from "@lit-labs/signals";
import { LitElement, ReactiveElement } from "lit";

import { ShadeMixerLitElement } from "./shade-mixer-lit-element";

export interface EffectOptions {
    /**
     * By default effects run after the element has updated. If `beforeUpdate`
     * is set to `true`, the effect will run before the element updates.
     */
    beforeUpdate?: boolean;
    /**
     * By default, effects are automatically disposed when the element is
     * disconnected. If `manualDispose` is set to `true`, the effect will not
     * be automatically disposed, and you must call the returned function to
     * dispose of the effect manually.
     */
    manualDispose?: boolean;
}

/**
 * A LitElement base class extended with SignalWatcher capabilities.
 *
 * This class allows LitElement components to reactively watch for changes
 */
export const SignalWatcherLitElement = SignalWatcher(LitElement) as ({
  new (): LitElement & {
    updateEffect(fn: () => void, options?: EffectOptions): () => void;
  }
});

/**
 * A ReactiveElement base class extended with SignalWatcher capabilities: for elements that render no
 * template into their light DOM. Without a template there are no Lit markers among their children,
 * so a copy made with `cloneNode` and kept in sync by `DomClone`, whose children are rebuilt from the
 * original's, keeps updating.
 */
// ReactiveElement is declared abstract (it has no render of its own), SignalWatcher wants a constructor.
export const SignalWatcherReactiveElement = SignalWatcher(ReactiveElement as unknown as new () => ReactiveElement) as ({
  new (): ReactiveElement & {
    updateEffect(fn: () => void, options?: EffectOptions): () => void;
  }
});

export const ShadeMixerSignalWatcherLitElement = SignalWatcher(ShadeMixerLitElement) as ({
  new (): ShadeMixerLitElement & {
    updateEffect(fn: () => void, options?: EffectOptions): () => void;
  }
});
