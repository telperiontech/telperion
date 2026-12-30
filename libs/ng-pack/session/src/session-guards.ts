import { inject, Injector, runInInjectionContext } from '@angular/core';
import { type CanActivateFn, type GuardResult, Router, UrlTree } from '@angular/router';
import { deferMaybeAsync } from '@telperion/rx-utils/defer-maybe-async';
import type { MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import type { FacetSources, SessionState } from '@telperion/app-kit/session';
import { defer, filter, switchMap, take } from 'rxjs';

import { nextUrl } from './next-url';
import { resolveSession, type SessionRef } from './session-signal';

/** Options of the guards */
export interface SessionGuardOptions {
  /**
   * Where to go instead: an address of the app, which gets the wanted one as the `next` parameter, or a function that
   * is given the wanted one and answers as a guard does, in an injection context (e.g. to go to the sign-in page of
   * another site and answer `false`)
   */
  otherwise: string | ((next: string) => MaybeAsync<GuardResult>);
}

type Known<Data, Facets extends FacetSources<never>> = Exclude<SessionState<Data, Facets>, { status: 'unknown' }>;

/** A guard that waits until `allows` can tell, and opens the page or goes elsewhere */
function guard<Data, Facets extends FacetSources<never>>(
  ref: SessionRef<Data, Facets>,
  allows: (state: Known<Data, Facets>) => boolean | undefined,
  instead: (url: string) => MaybeAsync<GuardResult>,
): CanActivateFn {
  return (_, { url }) => {
    const injector = inject(Injector);

    return defer(() => runInInjectionContext(injector, () => resolveSession(ref)).state$).pipe(
      filter(state => state.status !== 'unknown' && allows(state) !== undefined),
      take(1),
      switchMap(state => deferMaybeAsync(() => allows(state as Known<Data, Facets>) || runInInjectionContext(injector, () => instead(url)))),
    );
  };
}

/** The page of `otherwise`, with the wanted one as `next` */
function away({ otherwise }: SessionGuardOptions): (url: string) => MaybeAsync<GuardResult> {
  return typeof otherwise === 'function' ? otherwise : url => {
    const { root, queryParams, fragment } = inject(Router).parseUrl(otherwise);

    return new UrlTree(root, { ...queryParams, next: url }, fragment);
  };
}

/**
 * Opens a page only with a session. It waits while the session is not known, also while the server cannot be reached:
 * show the `error` of the state in the app's shell, with a button for `session.retry()`.
 *
 * A page that is open stays open when the session ends; follow `state$` to leave it.
 *
 * ```ts
 * { path: 'account', component: AccountPage, canActivate: [sessionGuard(session, { otherwise: '/sign-in' })] }
 * ```
 */
export function sessionGuard<Data, Facets extends FacetSources<never>>(ref: SessionRef<Data, Facets>, options: SessionGuardOptions): CanActivateFn {
  return guard(ref, ({ status }) => status === 'active', away(options));
}

/**
 * Opens a page only with a facet of the session, e.g. a recent sign-in. It waits until the facet is known. Without a
 * session there are no facets either, so put `sessionGuard` before it to send those people somewhere else.
 *
 * ```ts
 * canActivate: [sessionGuard(session, { otherwise: '/sign-in' }), facetGuard(session, 'recentSignIn', { otherwise: '/confirm' })]
 * ```
 */
export function facetGuard<Data, Facets extends FacetSources<never>>(
  ref: SessionRef<Data, Facets>,
  name: NoInfer<keyof Facets & string>,
  options: SessionGuardOptions,
): CanActivateFn {
  return guard(ref, state => {
    const facet = state.status === 'active' ? state.facets[name] : null;

    return facet === undefined ? undefined : facet !== null;
  }, away(options));
}

/**
 * Opens a page only without a session, e.g. the sign-in page. Somebody with one goes to the page's `next` parameter
 * when that is an address of this app, else to `otherwise`.
 *
 * ```ts
 * { path: 'sign-in', component: SignInPage, canActivate: [noSessionGuard(session, { otherwise: '/' })] }
 * ```
 */
export function noSessionGuard<Data, Facets extends FacetSources<never>>(ref: SessionRef<Data, Facets>, { otherwise }: { otherwise: string }): CanActivateFn {
  return guard(ref, ({ status }) => status === 'none', url => {
    const router = inject(Router);

    return router.parseUrl(nextUrl(router.parseUrl(url).queryParamMap.get('next'), otherwise));
  });
}
