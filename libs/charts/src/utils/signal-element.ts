import { SignalWatcher } from '@lit-labs/signals';
import { LitElement } from 'lit';

/** What `SignalWatcher` adds: effects tied to the element's updates, disposed when it disconnects */
export interface SignalEffects {
  updateEffect(fn: () => void, options?: { beforeUpdate?: boolean; manualDispose?: boolean }): () => void;
}

/**
 * A LitElement that re-renders when a signal its template reads changes, and runs signal effects (`updateEffect`).
 * Typed by hand like `SignalWatcherLitElement` in `@telperion/elements`: the mixin's own type names an interface
 * that `@lit-labs/signals` does not export, which declaration files cannot refer to.
 */
export const SignalLitElement = SignalWatcher(LitElement) as unknown as Omit<typeof LitElement, 'prototype'> & (new () => LitElement & SignalEffects);
