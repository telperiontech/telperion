import { jsonEqual } from '@telperion/js-utils/object/json-equal';

import type { FacetSources, FacetValues, SessionEnd, SessionState } from '../session.types';

/** Everything a session knows at one moment */
export interface SessionModel<Data> {
  /** `undefined` until it is known */
  readonly data: Data | null | undefined;
  readonly identity: string | null;
  readonly facets: Readonly<Record<string, object | null>>;
  readonly ended: SessionEnd | null;
  /** Why the session will be over once its source says so; without a reason it ended elsewhere */
  readonly ending: SessionEnd | null;
  readonly error: unknown;
}

/** What happens to a session; a facet belongs to the session of `identity` */
export type SessionEvent<Data> =
  | { readonly type: 'reading' }
  | { readonly type: 'saved'; readonly data: Data | null }
  | { readonly type: 'ending'; readonly reason: SessionEnd | null }
  | { readonly type: 'failed'; readonly error: unknown }
  | { readonly type: 'facet'; readonly identity: string | null; readonly name: string; readonly value: object | null };

type Reducer<Data, Event> = (model: SessionModel<Data>, event: Event) => SessionModel<Data>;
type Reducers<Data> = {
  readonly [Type in SessionEvent<Data>['type']]: Reducer<Data, Extract<SessionEvent<Data>, { type: Type }>>;
};

export const UNKNOWN_SESSION: SessionModel<never> = { data: undefined, identity: null, facets: {}, ended: null, ending: null, error: null };

/** How each event changes a session */
export function sessionReducer<Data>(identityOf: (data: Data) => string): Reducer<Data, SessionEvent<Data>> {
  // One that is over already keeps its reason
  const over = ({ data, ended, ending }: SessionModel<Data>): SessionModel<Data> => ({
    ...UNKNOWN_SESSION,
    data: null,
    ended: data ? (ending ?? 'elsewhere') : ended,
  });
  // The same object while nothing changed, so nothing that follows it starts again
  const active = (model: SessionModel<Data>, data: Data, identity: string): SessionModel<Data> => ({
    ...UNKNOWN_SESSION,
    data: jsonEqual(model.data, data) ? model.data : data,
    identity,
    facets: model.identity === identity ? model.facets : UNKNOWN_SESSION.facets,
  });
  // Data nobody can be read from, e.g. of an older version of the app, is no session: the app can ask for a new sign-in
  const read = (model: SessionModel<Data>, data: Data): SessionModel<Data> => {
    try {
      return active(model, data, identityOf(data));
    } catch (error) {
      return { ...over(model), error };
    }
  };
  const reducers: Reducers<Data> = {
    reading: model => ({ ...model, error: null }),
    saved: (model, { data }) => (data === null ? over(model) : read(model, data)),
    ending: (model, { reason }) => ({ ...model, ending: reason }),
    failed: (model, { error }) => ({ ...model, error }),
    facet: (model, { identity, name, value }) => (model.identity === identity
      ? { ...model, facets: { ...model.facets, [name]: value } }
      : model),
  };

  return (model, event) => (reducers[event.type] as Reducer<Data, SessionEvent<Data>>)(model, event);
}

/** What the app sees of a session */
export function sessionState<Data, Facets extends FacetSources<never>>(model: SessionModel<Data>): SessionState<Data, Facets> {
  const { data, identity, facets, ended, error } = model;

  return data === undefined
    ? { status: 'unknown', error }
    : data === null
      ? { status: 'none', ended, error }
      : { status: 'active', data, identity: identity!, facets: facets as FacetValues<Facets>, error };
}

/** Whether the app sees the same in both */
export function sameState(a: SessionModel<unknown>, b: SessionModel<unknown>): boolean {
  return (['data', 'identity', 'facets', 'ended', 'error'] as const).every(key => a[key] === b[key]);
}
