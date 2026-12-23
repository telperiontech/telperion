import { acquire } from '@telperion/rx-utils/acquire';
import { catchError, defer, finalize, map, type Observable, of, startWith, switchMap } from 'rxjs';

import type { MfeBootstrap, MfeProps, MfeRemoteModule, MfeUnmount } from './contract';

/**
 * Which remote {@link mountMfe} mounts, and where
 *
 * @template C The shell's services, see {@link MfeProps}
 */
export interface MountMfeOptions<C> extends MfeProps<C> {
  /** Loads the remote's module: Native Federation, Module Federation, a plain `import()`, … */
  readonly load: () => MfeRemoteModule<C> | Promise<MfeRemoteModule<C>>;
  /** The element the remote is added to, in a box of its own */
  readonly host: HTMLElement;
}

/** How far a mount is; `error` carries what loading or starting the remote failed with */
export type MfeState = { readonly status: 'loading' } | { readonly status: 'ready' } | { readonly status: 'error'; readonly error: unknown };

/**
 * Mounts a remote for as long as the Observable is subscribed, and emits how far it is: `loading`, then `ready`
 * or `error`. Unsubscribing takes the remote down.
 *
 * ```ts
 * import { mountMfe } from '@telperion/mfe';
 *
 * const state$ = mountMfe({
 *   load: () => import('./calendar/bootstrap'),
 *   host: document.querySelector('main')!,
 *   basePath: '/calendar',
 *   context: { user$ },
 * });
 * ```
 *
 * Subscribing again mounts again, so switching remotes and retrying are both a `switchMap`:
 *
 * ```ts
 * retry$.pipe(startWith(null), switchMap(() => mountMfe(options)));
 * ```
 *
 * - A remote whose subscriber left while its module was loading is never started. One that was already starting
 *   is taken down as soon as it is up.
 * - Every mount gets a box of its own in `host` (a `<div>` with `display: contents`), so a remote that is late to
 *   start or to clean up never touches its successor. Other content of `host` is left alone.
 * - A failure to load or start is the `error` state, not an error of the Observable; nothing is logged. A failing
 *   unmount is reported as an unhandled RxJS error (`config.onUnhandledError`).
 * - Retrying calls `load` again. Whether that helps is up to the loader: some remember a file that failed to
 *   download until the page reloads.
 *
 * @param options The remote and the place to mount it
 * @returns An Observable of the mount's state, which never completes on its own while the remote is mounted
 */
export function mountMfe<C>({ load, host, basePath, context }: MountMfeOptions<C>): Observable<MfeState> {
  return defer(async () => load()).pipe(
    switchMap(({ bootstrap }) => run(bootstrap, host, { basePath, context })),
    map((): MfeState => ({ status: 'ready' })),
    startWith<MfeState>({ status: 'loading' }),
    catchError((error: unknown) => of<MfeState>({ status: 'error', error })),
  );
}

/** Runs the remote in a box of its own; on unsubscribe the remote is unmounted first, then its box goes */
function run<C>(bootstrap: MfeBootstrap<C>, host: HTMLElement, props: MfeProps<C>): Observable<MfeUnmount> {
  return defer(() => {
    const box = host.ownerDocument.createElement('div');

    // Lays the remote out as if it were a direct child of the host
    box.style.display = 'contents';
    host.append(box);

    return acquire(() => bootstrap(box, props), unmount => unmount()).pipe(finalize(() => box.remove()));
  });
}
