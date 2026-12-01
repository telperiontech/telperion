import { inject, Injectable, Injector, isSignal, runInInjectionContext } from '@angular/core';
import { map as objectMap } from '@telperion/js-utils/object/map';
import { toObservable } from '@telperion/ng-pack/utils';
import { first, map, type Observable, switchMap, throwError } from 'rxjs';

import { API_OPTIONS, type ApiBaseUrl } from './api-options';
import type { ApiUrl } from './api-url';
import { resolveOnce } from './resolve-once';

/**
 * The services of `provideApi()`: where an {@link ApiUrl} goes. A service's factory runs once, when the service
 * is first used, in the injection context; so it may depend on services that send requests while they are created.
 * Provided by `provideApi()`, for transports other than `HttpClient` (e.g. `withApiServices()` of the SSE client).
 */
@Injectable()
export class ApiServices {
  readonly #injector = inject(Injector);

  /** The base URL of each service, its factory called on first use */
  readonly #baseUrls: Readonly<Record<string, Observable<ApiBaseUrl>>> = objectMap(inject(API_OPTIONS).services, service =>
    resolveOnce(() => (typeof service === 'function' && !isSignal(service) ? runInInjectionContext(this.#injector, service) : service)),
  );

  /**
   * The full URL of an API URL, once its service's base URL has a value. Fails for a service that is not in
   * `provideApi({ services })`.
   */
  url(target: ApiUrl): Observable<string> {
    const baseUrl = this.#baseUrls[target.service];

    return baseUrl === undefined
      ? throwError(() => new Error(`Unknown API service '${target.service}'; add it to provideApi({ services })`))
      : baseUrl.pipe(
        switchMap(value => toObservable(value, this.#injector).pipe(first())),
        map(value => target.on(value)),
      );
  }
}
