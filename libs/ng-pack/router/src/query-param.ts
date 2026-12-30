import { inject, Injector, type Signal } from '@angular/core';
import { type NavigationBehaviorOptions, Router } from '@angular/router';

import { paramSignal, type ParamSignalOptions } from './param-signal';

/** A query parameter as a signal that can also be changed: see {@link queryParam} */
export type QueryParamSignal = Signal<string> & {
  /**
   * Navigates to the current page with another value of the parameter. The other parameters and the fragment stay;
   * `null` and `''` take the parameter out of the URL.
   *
   * It is a navigation, so the signal changes when the router is done, and a guard may refuse it. A navigation
   * started before the last one ended replaces it: change several parameters at once with `router.navigate`.
   *
   * @param value The new value
   * @param options Those of the router, e.g. `{ replaceUrl: true }` for no new history entry
   * @returns What the router answers: whether it navigated
   */
  set(value: string | null, options?: NavigationBehaviorOptions): Promise<boolean>;
};

/**
 * A query parameter of the current URL (`tab` of `?tab=members`) as a signal, `''` while the URL has none.
 * A parameter given more than once reads as its first value.
 *
 * Follows navigation: the signal changes whenever the query parameter does, also when the router reuses the
 * component. `set` changes the parameter in the URL and leaves the rest of it alone.
 *
 * @example
 * ```ts
 * import { queryParam } from '@telperion/ng-pack/router';
 *
 * export class SettingsPage {
 *   readonly tab = queryParam('tab');
 *   readonly activeTab = computed(() => this.tab() || 'general');
 * }
 * ```
 * ```html
 * <button (click)="tab.set('members')">Members</button>
 * <input type="search" [value]="search()" (input)="search.set($event.target.value, { replaceUrl: true })" />
 * ```
 *
 * @param name The query parameter's name
 * @param options The injector, outside an injection context
 * @returns A signal of the parameter's value, `''` while it is missing
 */
export function queryParam(name: string, { injector = inject(Injector) }: ParamSignalOptions = {}): QueryParamSignal {
  const router = injector.get(Router);
  const param = paramSignal(route => route.queryParamMap, name, { injector });

  return Object.assign(param, {
    set: (value: string | null, options?: NavigationBehaviorOptions) =>
      router.navigate([], { ...options, queryParams: { [name]: value || null }, queryParamsHandling: 'merge', preserveFragment: true }),
  });
}
