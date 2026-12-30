import { linkClicks } from '@telperion/dom-utils/event/link-clicks';
import { acquire } from '@telperion/rx-utils/acquire';
import { catchError, defer, filter, finalize, ignoreElements, map, merge, type Observable, of, startWith, switchMap, tap, throwError, timeout } from 'rxjs';

import type { MfeProps, MfeRemoteModule, MfeUnmount } from './contract';
import { MfeContractError, MfeTimeoutError } from './errors';
import { mountProps, type MountSource } from './mount-props';
import { withStyles } from './remote-styles';

/** One mount of a remote, for whoever makes its context */
export interface MfeMount {
  /** The element of the remote */
  readonly host: HTMLElement;
  /** Absolute path the remote is mounted under */
  readonly basePath: string;
  /** Aborts when the remote is unmounted or failed: what the context offers ends then */
  readonly signal: AbortSignal;
}

/**
 * Makes the context of each version of the contract, by its number: that of the version a remote asks for is made when it
 * is mounted.
 *
 * ```ts
 * const contexts = {
 *   1: () => oldContext, // until every remote is on 2
 *   2: () => context,
 * };
 * ```
 *
 * @template Services The type of the context of each version, e.g. `{ 1: OldContext; 2: ShellContext }`
 * @template Mount What the functions are told about the mount
 */
export type MfeContexts<Services = Record<number, unknown>, Mount = MfeMount> = {
  readonly [V in keyof Services]: (mount: Mount) => Services[V] | Promise<Services[V]>;
};

/** The module of a remote that is written for one of the versions, see {@link MfeContexts} */
export type MfeModuleFor<Services> = { [V in keyof Services]: MfeRemoteModule<Services[V]> }[keyof Services];

/**
 * Which remote {@link mountMfe} mounts, where, and what it gets from the shell
 *
 * @template Services The shell's services by the version of the contract, see {@link MfeContexts}
 */
export interface MountMfeOptions<Services = Record<number, unknown>> extends Pick<MfeProps, 'basePath' | 'navigation' | 'setTitle'> {
  /**
   * Loads the remote's module: `importMfe()`, Native Federation, Module Federation, …
   *
   * @param signal Aborts when the mount is over; with an error as its `reason.cause` when it failed, in whatever step
   */
  readonly load: (signal: AbortSignal) => MfeModuleFor<Services> | Promise<MfeModuleFor<Services>>;
  /** The element the remote is added to, in a box of its own */
  readonly host: HTMLElement;
  /** Makes the context for each version of the contract the shell serves */
  readonly contexts: MfeContexts<Services>;
  /**
   * How long the remote may take to load and start, in milliseconds
   *
   * @default 20000
   */
  readonly timeLimit?: number;
  /**
   * The remote is a part of a page that is not its own, e.g. a section next to an open item: its title is ignored, and
   * it hears every address instead of those below its base path.
   *
   * @default false
   */
  readonly part?: boolean;
}

/** How far a mount is; `error` carries what loading or starting the remote failed with */
export type MfeState = { readonly status: 'loading' } | { readonly status: 'ready' } | { readonly status: 'error'; readonly error: unknown };

/** The longest time a timer can wait */
const LONGEST = 2 ** 31 - 1;

/**
 * Mounts a remote for as long as the Observable is subscribed, and emits how far it is: `loading`, then `ready`
 * or `error`. Unsubscribing takes the remote down.
 *
 * ```ts
 * import { browserNavigation, importMfe, mountMfe } from '@telperion/mfe';
 *
 * const state$ = mountMfe({
 *   load: signal => importMfe('https://calendar.example.com/remote.js', { signal }),
 *   host: document.querySelector('main')!,
 *   basePath: '/calendar',
 *   navigation: browserNavigation(),
 *   setTitle: title => (document.title = `${title} – Example`),
 *   contexts: { 1: () => ({ user$ }) },
 * });
 * ```
 *
 * Subscribing again mounts again, so switching remotes and retrying are both a `switchMap`:
 *
 * ```ts
 * retry$.pipe(startWith(null), switchMap(() => mountMfe(options)));
 * ```
 *
 * - The remote gets the shell's services in the version it asks for (its `contract`). One that asks for a version the
 *   shell does not serve is not started: the error is a {@link MfeContractError}.
 * - Its `styles` are in the page exactly while it is, and loaded before it starts.
 * - Clicks on its plain links (`<a href>`) to pages of the site go through `navigation`, see `linkClicks` of
 *   `@telperion/dom-utils`. A link with `target="_self"` loads its page anew.
 * - Once it is gone it neither navigates nor names the page, and `url$` ends.
 * - A remote that is not up within `timeLimit` is an error, a {@link MfeTimeoutError}.
 * - A remote whose subscriber left while its module was loading is never started. One that was already starting
 *   is taken down as soon as it is up.
 * - Every mount gets a box of its own in `host` (a `<div>` with `display: contents`), so a remote that is late to
 *   start or to clean up never touches its successor. Other content of `host` is left alone.
 * - A failure is the `error` state, not an error of the Observable; nothing is logged. A failing unmount is reported
 *   as an unhandled RxJS error (`config.onUnhandledError`).
 *
 * @param options The remote, the place to mount it, and what it gets from the shell
 * @returns An Observable of the mount's state, which never completes on its own while the remote is mounted
 */
export function mountMfe<Services>(options: MountMfeOptions<Services>): Observable<MfeState> {
  // The compiler has matched the module with a version; here it is one of any
  const { load, host, contexts, timeLimit = 20_000 } = options as MountMfeOptions;

  return defer(() => {
    const ended = new AbortController();

    return defer(async () => load(ended.signal)).pipe(
      switchMap(module => withStyles(host, module.styles ?? [], run(module, contextOf(contexts, module), options, ended.signal))),
      timeout({ first: Math.min(timeLimit, LONGEST), with: () => throwError(() => new MfeTimeoutError(timeLimit)) }),
      map((): MfeState => ({ status: 'ready' })),
      startWith<MfeState>({ status: 'loading' }),
      tap({ error: (cause: unknown) => ended.abort(new Error('The remote failed', { cause })) }),
      catchError((error: unknown) => of<MfeState>({ status: 'error', error })),
      finalize(() => ended.abort()),
    );
  });
}

/** What makes the context of the version the remote was written for */
function contextOf(contexts: MfeContexts, { contract = 1 }: MfeRemoteModule): MfeContexts[number] {
  if (!Object.hasOwn(contexts, contract)) {
    throw new MfeContractError(contract, Object.keys(contexts).map(Number));
  }

  return contexts[contract];
}

/** Runs the remote in a box of its own; on unsubscribe the remote is unmounted first, then its box goes */
function run(
  { bootstrap }: MfeRemoteModule,
  context: MfeContexts[number],
  { host, basePath, navigation, setTitle, part = false }: Pick<MountMfeOptions, 'part' | Exclude<keyof MountSource, 'part'>>,
  signal: AbortSignal,
): Observable<MfeUnmount> {
  return defer(() => {
    const box = host.ownerDocument.createElement('div');
    const props = mountProps(box, { host, basePath, navigation, setTitle, part }, signal);
    // Heard outside the box: a framework that listens on the remote's own element, as React does, comes first
    const links$ = linkClicks(host).pipe(
      filter(({ event }) => event.composedPath().includes(box)),
      tap(({ event, url: { pathname, search, hash } }) => {
        event.preventDefault();
        void props.navigation.navigate(`${pathname}${search}${hash}`);
      }),
      ignoreElements(),
    );
    const start = async () => {
      const services = await context({ host: box, basePath, signal });

      signal.throwIfAborted();

      return bootstrap(box, { ...props, context: services });
    };

    // Lays the remote out as if it were a direct child of the host
    box.style.display = 'contents';
    host.append(box);

    return merge(links$, acquire(start, unmount => unmount())).pipe(finalize(() => box.remove()));
  });
}
