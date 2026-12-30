import type { Observable, ObservedValueOf } from 'rxjs';

import { cookieSession } from '../../src/session/cookie-session';
import { createSession } from '../../src/session/create-session';
import type { Session, WritableSession } from '../../src/session/session.types';
import type { SessionSource } from '../../src/session/session-source';
import { validUntil } from '../../src/session/valid-until';

interface Grant {
  readonly recentUntil: number;
  readonly user: { readonly id: string };
}

interface Facets {
  readonly recentSignIn: { until: number } | null | undefined;
  readonly plan: { readonly name: string } | null | undefined;
}

declare const source: SessionSource<Grant>;
declare const given: Promise<Grant | null>;
declare const plan$: Observable<{ readonly name: string } | null>;

/** The facets of an active session */
type FacetsOf<Of extends Pick<Session<Grant>, 'state$'>> = Extract<ObservedValueOf<Of['state$']>, { status: 'active' }>['facets'];

describe('createSession infers', () => {
  const identity = (grant: Grant) => grant.user.id;

  it('the data and the facets from the options, without type arguments', () => {
    const session = createSession({
      source,
      identity: grant => grant.user.id,
      renew: async grant => grant,
      expiresAt: grant => grant.recentUntil,
      facets: {
        recentSignIn: grant => validUntil(grant.recentUntil, { until: grant.recentUntil }),
        plan: () => plan$,
      },
    });

    expectTypeOf(session).toExtend<WritableSession<Grant>>();
    expectTypeOf<FacetsOf<typeof session>>().toEqualTypeOf<Facets>();
    expectTypeOf(session.refuse).parameter(0).toEqualTypeOf<'session' | 'recentSignIn' | 'plan'>();
  });

  it('them from a source made in place', () => {
    const session = createSession({
      source: cookieSession({ ask: () => given, mark: 'my-app' }),
      identity: grant => grant.user.id,
      facets: { recentSignIn: grant => validUntil(grant.recentUntil, { until: grant.recentUntil }), plan: () => plan$ },
    });

    expectTypeOf<FacetsOf<typeof session>>().toEqualTypeOf<Facets>();
  });

  it('them from data that is only read, which nobody can start', () => {
    const session = createSession({ source: given, identity, facets: { recentSignIn: grant => ({ until: grant.recentUntil }), plan: () => plan$ } });

    expectTypeOf<FacetsOf<typeof session>>().toEqualTypeOf<Facets>();
    expectTypeOf(session).not.toHaveProperty('start');
  });

  it('no facets when there are none', () => {
    expectTypeOf(createSession({ source, identity }).refuse).parameter(0).toEqualTypeOf<'session'>();
  });
});
