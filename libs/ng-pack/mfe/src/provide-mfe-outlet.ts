import { type EnvironmentProviders, InjectionToken, makeEnvironmentProviders } from '@angular/core';
import type { MfeContexts, MfeModuleFor, MfeMount, MfeNavigation, MountMfeOptions } from '@telperion/mfe';

/** One mount of an outlet, for whoever makes its context */
export interface MfeOutletMount extends MfeMount {
  /** The `remote` of the outlet */
  readonly remote: string;
  /** The `data` of the outlet */
  readonly data: unknown;
}

/**
 * How `<tng-mfe-outlet>` gets its remotes, and what it hands to them
 *
 * @template Services The shell's services by the version of the contract, e.g. `{ 1: ShellContext }`
 */
export interface MfeOutletOptions<Services = Record<number, unknown>> extends Pick<MountMfeOptions, 'timeLimit'> {
  /**
   * Loads a remote's module by the name given to the outlet, e.g. with `importMfe()` of `@telperion/mfe`
   *
   * @param signal Aborts when the mount is over, also when it failed later: give it to `importMfe()`
   */
  readonly load: (remote: string, signal: AbortSignal) => MfeModuleFor<Services> | Promise<MfeModuleFor<Services>>;
  /**
   * Makes the services a remote receives, for each version of the contract the shell serves. Remotes say theirs with
   * `contract`, and get version 1 without it:
   *
   * ```ts
   * contexts: { 1: ({ remote, basePath, data, signal }) => ({ user, fetch }) }
   * ```
   */
  readonly contexts: MfeContexts<Services, MfeOutletMount>;
  /**
   * Shows the title a remote gave
   *
   * @default Angular's `Title`
   */
  readonly setTitle?: (title: string) => void;
  /**
   * Whether an address below the app's base path is one of its pages. Others that a remote links to, such as files or
   * another app of the origin, are loaded as a document.
   *
   * @default every address is
   */
  readonly isPage?: (url: URL) => boolean;
  /**
   * The address bar, for a shell that does not use Angular's `Router`, e.g. `browserNavigation()` of `@telperion/mfe`.
   * `isPage` is for the `Router` only
   *
   * @default the app's `Router`
   */
  readonly navigation?: MfeNavigation;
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
 *   return {
 *     load: (remote, signal) => importMfe(shell.remotes[remote], { signal }),
 *     contexts: { 1: () => shell },
 *   };
 * })
 * ```
 *
 * @param options Returns the options; called once, in an injection context
 */
export function provideMfeOutlet<Services>(options: () => MfeOutletOptions<Services>): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: MFE_OUTLET_OPTIONS, useFactory: options }]);
}
