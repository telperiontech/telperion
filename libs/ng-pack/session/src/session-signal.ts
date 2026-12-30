import { assertInInjectionContext, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { FacetSources, Session, SessionState } from '@telperion/app-kit/session';

/** A session, or a function that gets it, called in an injection context: `() => inject(AccountSession)` */
export type SessionRef<Data, Facets extends FacetSources<never>> = Session<Data, Facets> | (() => Session<Data, Facets>);

/** The session of a {@link SessionRef}; call it in an injection context */
export function resolveSession<Data, Facets extends FacetSources<never>>(ref: SessionRef<Data, Facets>): Session<Data, Facets> {
  return typeof ref === 'function' ? ref() : ref;
}

/**
 * The state of a session of `@telperion/app-kit/session` as a signal, `unknown` until it is known. Call it in an injection
 * context.
 *
 * ```ts
 * readonly account = sessionSignal(session);
 * readonly name = computed(() => {
 *   const account = this.account();
 *
 *   return account.status === 'active' ? account.data.user.name : null;
 * });
 * ```
 */
export function sessionSignal<Data, Facets extends FacetSources<never>>(ref: SessionRef<Data, Facets>): Signal<SessionState<Data, Facets>> {
  assertInInjectionContext(sessionSignal);

  return toSignal(resolveSession(ref).state$, { initialValue: { status: 'unknown', error: null } });
}
