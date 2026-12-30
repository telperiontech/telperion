import { LiveSession } from './core/live-session';
import type { FacetSources, Session, SessionOptions, WritableSession } from './session.types';
import type { SessionInput, SessionSource } from './session-source';

/**
 * Creates a session: one place that knows whether there is one, whose it is and why it ended, that renews it once
 * for everybody, and that runs work with it.
 *
 * It knows no HTTP and no framework, and has no globals: several sessions, e.g. one per account, live side by side.
 * `@telperion/app-kit/session/http` puts it on `fetch`.
 *
 * ```ts
 * const session = createSession({
 *   source: storedSession<Grant>(new ReactiveWebLocalStorage('my-app'), 'session'),
 *   identity: grant => grant.user.id,
 *   renew: grant => api.refresh(grant.refreshToken), // new data, or null when the session is over
 * });
 *
 * session.state$.subscribe(state => render(state));
 * await session.start(grant);
 * ```
 *
 * Leave the type arguments out: the data's type comes from the source, the facets' from `facets`.
 */
export function createSession<Data, Facets extends FacetSources<Data> = Record<never, never>>(
  options: SessionOptions<Data, Facets, SessionSource<Data>>,
): WritableSession<Data, Facets>;
export function createSession<Data, Facets extends FacetSources<Data> = Record<never, never>>(
  options: SessionOptions<Data, Facets>,
): Session<Data, Facets>;
export function createSession<Data, Facets extends FacetSources<Data>>(
  options: SessionOptions<Data, Facets, SessionInput<Data>>,
): WritableSession<Data, Facets> {
  return new LiveSession(options);
}
