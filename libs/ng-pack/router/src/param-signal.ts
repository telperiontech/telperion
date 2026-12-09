import { inject, Injector, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, type ParamMap } from '@angular/router';
import { map, type Observable } from 'rxjs';

/**
 * Options of {@link routeParam} and {@link queryParam}
 */
export interface ParamSignalOptions {
  /**
   * Injector to read the `ActivatedRoute` from and to create the signal with, outside an injection context
   */
  injector?: Injector;
}

/**
 * A parameter of one of the `ActivatedRoute`'s parameter maps as a signal, `''` while it is missing.
 * The maps of `ActivatedRoute` replay their current value, so the signal has one from the start.
 *
 * @param pick The parameter map to read, e.g. `route => route.paramMap`
 * @param name The parameter's name
 * @param options The injector, outside an injection context
 * @returns A signal of the parameter's value
 */
export function paramSignal(
  pick: (route: ActivatedRoute) => Observable<ParamMap>,
  name: string,
  { injector }: ParamSignalOptions,
): Signal<string> {
  const route = (injector ?? inject(Injector)).get(ActivatedRoute);

  return toSignal(pick(route).pipe(map(params => params.get(name) ?? '')), { requireSync: true, injector });
}
