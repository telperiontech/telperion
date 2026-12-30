import { ErrorHandler, inject, Injector, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, type NavigationBehaviorOptions, type NavigationExtras, Router, UrlTree } from '@angular/router';
import { catchError, concat, defer, ignoreElements, type Observable, of, switchMap } from 'rxjs';

import type { ParamSignalOptions } from './param-signal';

/** A link with what the router takes along with it, e.g. `{ to: ['..', id], replaceUrl: true }` */
export type NavigationTargetOptions =
  | ({ to: string | UrlTree } & NavigationBehaviorOptions)
  | ({ to: readonly unknown[] } & Omit<NavigationExtras, 'relativeTo'>);

/**
 * Where {@link navigateOn} goes: an address (`/members?tab=new`, or `../members` from the current route), the commands
 * of a `routerLink` (`['..', id]`), a `UrlTree`, or one of them with options
 */
export type NavigationTarget = string | readonly unknown[] | UrlTree | NavigationTargetOptions;

/**
 * Navigates to each target of a stream, e.g. to the new project once it is created.
 *
 * - Addresses and commands that do not start with `/` are resolved from the route of the injection context, as
 *   `routerLink` does.
 * - It stops with the component (or the injector). A newer target replaces a navigation still going on.
 * - The signal it returns is `true` while a navigation runs, to keep a button disabled until the page changes.
 * - A navigation that fails is given to the `ErrorHandler`, and the next target is still followed.
 *
 * @example
 * ```ts
 * import { navigateOn } from '@telperion/ng-pack/router';
 *
 * export class NewProjectPage {
 *   readonly create = actionSignal({ request: (name: string, { http }) => http.post<Project>('/api/projects', { name }) });
 *   readonly leaving = navigateOn(this.create.succeeded.pipe(map(({ id }) => ['..', id])));
 * }
 * ```
 * ```html
 * <button [disabled]="create.pending() || leaving()">Create</button>
 * ```
 *
 * @param targets Where to go, each time it emits
 * @param options The injector, outside an injection context
 * @returns Whether a navigation runs now
 */
export function navigateOn(targets: Observable<NavigationTarget>, { injector = inject(Injector) }: ParamSignalOptions = {}): Signal<boolean> {
  const router = injector.get(Router);
  const errors = injector.get(ErrorHandler);
  const relativeTo = injector.get(ActivatedRoute);
  const reported = <T>(source: Observable<T>): Observable<T | false> =>
    source.pipe(catchError((error: unknown) => (errors.handleError(error), of(false as const))));
  const navigating$ = targets.pipe(
    switchMap(target => {
      const { to, ...options } = withOptions(target);

      return concat(
        of(true),
        defer(() => router.navigateByUrl(urlTree(to, options, router, relativeTo), options)).pipe(reported, ignoreElements()),
        of(false),
      );
    }),
    reported,
  );

  return toSignal(navigating$, { initialValue: false, injector });
}

type Link = NavigationTargetOptions['to'];

/** Every target as a link with options */
function withOptions(target: NavigationTarget): { to: Link } & NavigationExtras {
  return isLink(target) ? { to: target } : target;
}

function isLink(target: NavigationTarget): target is Link {
  return typeof target === 'string' || Array.isArray(target) || target instanceof UrlTree;
}

/** Every link as a `UrlTree`; one that starts with `/` is read as it is, with its matrix parameters and outlets */
function urlTree(to: Link, extras: NavigationExtras, router: Router, relativeTo: ActivatedRoute): UrlTree {
  if (to instanceof UrlTree) return to;

  if (typeof to !== 'string') return router.createUrlTree(to, { ...extras, relativeTo });

  const url = router.parseUrl(to);
  const path = to.replace(/[?#].*$/s, '');

  return to.startsWith('/') ? url : router.createUrlTree(path ? [path] : [], { relativeTo, queryParams: url.queryParams, fragment: url.fragment ?? undefined });
}
