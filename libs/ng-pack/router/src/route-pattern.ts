import { inject, Injector, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

/**
 * A route of the router's state, as far as {@link routePatternOf} reads it
 */
export interface RoutePatternNode {
  readonly routeConfig: Pick<NonNullable<ActivatedRouteSnapshot['routeConfig']>, 'path'> | null;
  readonly firstChild: RoutePatternNode | null;
}

/**
 * Options of {@link routePattern}
 */
export interface RoutePatternOptions {
  /** Injector to read the `Router` from and to create the signal with, outside an injection context */
  injector?: Injector;
}

/**
 * The pattern of the active route (`/meetings/:id`) as a signal: the `path`s of the primary routes from the root
 * down to the leaf, joined; `'/'` before the first navigation and for the empty route.
 *
 * It names the page without what the URL carries, i.e. no parameter values, query or fragment: use it where the
 * page may be reported somewhere, e.g. as the path of an analytics page view, a log entry or an error report.
 *
 * ```ts
 * import { routePattern } from '@telperion/ng-pack/router';
 *
 * export class App {
 *   readonly page = routePattern(); // '/meetings/:id' on /meetings/42?tab=notes
 * }
 * ```
 *
 * It changes once per completed navigation; two navigations to the same pattern (`/meetings/1` → `/meetings/2`)
 * read as one value. Count navigations from the router's `NavigationEnd` events with {@link routePatternOf}.
 *
 * @param options The injector, outside an injection context
 * @returns A signal of the active route's pattern
 */
export function routePattern({ injector }: RoutePatternOptions = {}): Signal<string> {
  const router = (injector ?? inject(Injector)).get(Router);
  const patterns = router.events.pipe(
    filter(event => event instanceof NavigationEnd),
    startWith(null),
    map(() => routePatternOf(router.routerState.snapshot.root)),
  );

  return toSignal(patterns, { requireSync: true, injector });
}

/**
 * The pattern of a router state (`/meetings/:id`): the `path`s of its primary routes from `root` down to the leaf,
 * joined, with empty paths left out
 *
 * @param root The root of the router's state, e.g. `router.routerState.snapshot.root`
 * @returns The route pattern, `'/'` for the empty route
 */
export function routePatternOf(root: RoutePatternNode): string {
  return `/${routeChain(root)
    .map(route => route.routeConfig?.path ?? '')
    .filter(path => path !== '')
    .join('/')}`;
}

/** The route and its first children down to the leaf */
function routeChain(route: RoutePatternNode | null): RoutePatternNode[] {
  return route ? [route, ...routeChain(route.firstChild)] : [];
}
