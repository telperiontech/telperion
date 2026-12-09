import type { Signal } from '@angular/core';

import { paramSignal, type ParamSignalOptions } from './param-signal';

/**
 * A query parameter of the current URL (`tab` of `?tab=members`) as a signal, `''` while the URL has none.
 * A parameter given more than once reads as its first value.
 *
 * Follows navigation: the signal changes whenever the query parameter does, also when the router reuses the
 * component.
 *
 * Shorthand for `toSignal(inject(ActivatedRoute).queryParamMap.pipe(map(params => params.get(name) ?? '')), { requireSync: true })`.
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
 *
 * @param name The query parameter's name
 * @param options The injector, outside an injection context
 * @returns A signal of the parameter's value, `''` while it is missing
 */
export function queryParam(name: string, options: ParamSignalOptions = {}): Signal<string> {
  return paramSignal(route => route.queryParamMap, name, options);
}
