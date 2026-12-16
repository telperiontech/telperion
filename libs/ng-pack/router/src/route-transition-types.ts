import type { ActivatedRouteSnapshot, ViewTransitionInfo, ViewTransitionsFeatureOptions } from '@angular/router';

/**
 * The view transition types of a navigation, from the router's {@link ViewTransitionInfo} (the transition,
 * and the root snapshots it goes `from` and `to`). It runs in an injection context, so it can `inject()`
 * what it needs, e.g. the list that tells which way the next page lies.
 */
export type RouteTransitionTypes = (info: ViewTransitionInfo) => readonly string[];

/**
 * Options for the router's `withViewTransitions` that give each navigation view transition types by the
 * routes it goes between, for `:active-view-transition-type(…)` in the styles.
 *
 * `byRoute` is keyed by `from>to`: the route pattern shown before and after the navigation, i.e. the
 * `path`s of the activated routes from the root down the primary outlet, joined with `/` (`''` for the
 * empty path, `'meetings/:id'` for a child route). A navigation whose key is not in `byRoute` gets no
 * types. A type the browser cannot add (Chrome before 125 has no types) is left out.
 *
 * @example
 * ```ts
 * import { provideRouter, withViewTransitions } from '@angular/router';
 * import { routeTransitionTypes } from '@telperion/ng-pack/router';
 *
 * provideRouter(routes, withViewTransitions(routeTransitionTypes({
 *   '>settings': () => ['open'],
 *   'settings>': () => ['close'],
 *   'meetings>meetings/:id': () => ['forward'],
 * }, { skipInitialTransition: true })));
 * ```
 *
 * ```css
 * :active-view-transition-type(open)::view-transition-new(root) { animation: slide-up 250ms both; }
 * ```
 *
 * @param byRoute The types of a navigation by its `from>to` route patterns
 * @param options The other options of `withViewTransitions`, e.g. `skipInitialTransition`
 * @returns The options of `withViewTransitions`
 */
export function routeTransitionTypes(
  byRoute: Readonly<Record<string, RouteTransitionTypes>>,
  options: Omit<ViewTransitionsFeatureOptions, 'onViewTransitionCreated'> = {},
): ViewTransitionsFeatureOptions {
  return {
    ...options,
    onViewTransitionCreated: info =>
      (byRoute[`${routePattern(info.from)}>${routePattern(info.to)}`]?.(info) ?? []).forEach(type =>
        info.transition.types?.add(type),
      ),
  };
}

/** The route pattern a root snapshot shows: the `path`s down its primary outlet, `''` for the empty path */
function routePattern(root: ActivatedRouteSnapshot): string {
  return leaf(root)
    .pathFromRoot.map(snapshot => snapshot.routeConfig?.path ?? '')
    .filter(path => path !== '')
    .join('/');
}

/** The deepest activated route down the primary outlet */
function leaf(snapshot: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  return snapshot.firstChild ? leaf(snapshot.firstChild) : snapshot;
}
