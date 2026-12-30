import { deferMaybeAsync } from '@telperion/rx-utils/defer-maybe-async';
import { catchError, distinctUntilChanged, EMPTY, map, merge, type Observable, of, switchMap } from 'rxjs';

import type { FacetSources } from '../session.types';
import type { SessionEvent, SessionModel } from './session-model';

/** An error nobody waits for: reported as uncaught, as RxJS does */
function reportUncaught(error: unknown): Observable<null> {
  setTimeout(() => {
    throw error;
  });

  return of(null);
}

/** The values of the facets, each asked anew when the session's data changes. One that fails is absent */
export function facetEvents<Data>(model$: Observable<SessionModel<Data>>, facets: FacetSources<Data>): Observable<SessionEvent<Data>> {
  return model$.pipe(
    distinctUntilChanged((a, b) => a.data === b.data),
    switchMap(({ data, identity }) => (data
      ? merge(...Object.entries(facets).map(([name, facet]) => deferMaybeAsync(() => facet(data)).pipe(
        catchError(reportUncaught),
        map((value): SessionEvent<Data> => ({ type: 'facet', identity, name, value })),
      )))
      : EMPTY)),
  );
}
