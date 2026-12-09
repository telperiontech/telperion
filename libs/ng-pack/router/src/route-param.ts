import type { Signal } from '@angular/core';

import { paramSignal, type ParamSignalOptions } from './param-signal';

/**
 * A path parameter of the current route (`:id` of `meetings/:id`) as a signal, `''` while the route has none.
 *
 * Reads the `ActivatedRoute` of the injection context, i.e. the route of the component that calls it. It follows
 * the route: when the router reuses the component for another URL (`/meetings/1` → `/meetings/2`), the signal
 * changes with it, where `route.snapshot.paramMap` would keep the first value.
 *
 * Shorthand for `toSignal(inject(ActivatedRoute).paramMap.pipe(map(params => params.get(name) ?? '')), { requireSync: true })`.
 *
 * @example
 * ```ts
 * import { routeParam } from '@telperion/ng-pack/router';
 *
 * export class MeetingPage {
 *   readonly #id = routeParam('id');
 *   readonly meeting = fetcherSignal(() => `@@api/meetings/${this.#id()}`);
 * }
 * ```
 *
 * @param name The parameter's name, as in the route's `path`
 * @param options The injector, outside an injection context
 * @returns A signal of the parameter's value, `''` while it is missing
 */
export function routeParam(name: string, options: ParamSignalOptions = {}): Signal<string> {
  return paramSignal(route => route.paramMap, name, options);
}
