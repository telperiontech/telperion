import { type EnvironmentProviders, InjectionToken, makeEnvironmentProviders } from '@angular/core';
import type { MfeRemoteModule } from '@telperion/mfe';

/**
 * How `<tng-mfe-outlet>` gets its remotes, and what it hands to them
 *
 * @template C The shell's services
 */
export interface MfeOutletOptions<C = unknown> {
  /** Loads a remote's module by the name given to the outlet */
  readonly load: (remote: string) => MfeRemoteModule<C> | Promise<MfeRemoteModule<C>>;
  /** The services every remote receives */
  readonly context: C;
}

/** The options given to {@link provideMfeOutlet} */
export const MFE_OUTLET_OPTIONS = new InjectionToken<MfeOutletOptions>('MFE_OUTLET_OPTIONS');

/**
 * Tells every `<tng-mfe-outlet>` of the app how to load a remote and what to hand to it:
 *
 * ```ts
 * provideMfeOutlet(() => {
 *   const shell = inject(SHELL);
 *
 *   return { load: remote => shell.loadRemote(remote), context: shell };
 * })
 * ```
 *
 * @param options Returns the options; called once, in an injection context
 */
export function provideMfeOutlet<C>(options: () => MfeOutletOptions<C>): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: MFE_OUTLET_OPTIONS, useFactory: options }]);
}
