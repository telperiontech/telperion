import type { MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import type { Observable } from 'rxjs';

import type { SessionInput } from './session-source';

/** Why there is no session any more: ended by this app, by another tab or window, or refused by who gave it */
export type SessionEnd = 'here' | 'elsewhere' | 'refused';

/**
 * The facets of a session by name. A facet is a fact about the session that comes and goes by itself (a recent
 * sign-in, a subscription, acting for a customer): from the session's data, an object, or `null` while it is absent,
 * given now, later or as a stream.
 */
export type FacetSources<Data> = Readonly<Record<string, (data: Data) => MaybeAsync<object | null>>>;

/** What a value, a Promise or an Observable gives */
type Given<Input> = Input extends Observable<infer Value> ? Value : Awaited<Input>;

/** The facets as they are now: the object, `null` when absent, `undefined` until that is known */
export type FacetValues<Facets extends FacetSources<never>> = {
  readonly [Name in keyof Facets]: Given<ReturnType<Facets[Name]>> | null | undefined;
};

/**
 * A session at one moment
 *
 * - `unknown`: nothing has answered yet
 * - `none`: no session; `ended` is why the last one ended, `null` when there was none
 * - `active`: its `data`, whose it is, and its facets
 *
 * `error` is the last read or renewal that failed, `null` once one succeeds. It never ends a session: what could not
 * be asked is not known. Data that `identity` throws for is the one exception: it is no session, and `error` is what was
 * thrown.
 */
export type SessionState<Data, Facets extends FacetSources<never> = Record<never, never>> =
  | { readonly status: 'unknown'; readonly error: unknown }
  | { readonly status: 'none'; readonly ended: SessionEnd | null; readonly error: unknown }
  | {
    readonly status: 'active';
    readonly data: Data;
    readonly identity: string;
    readonly facets: FacetValues<Facets>;
    readonly error: unknown;
  };

/**
 * Options of `createSession`
 */
export interface SessionOptions<Data, Facets extends FacetSources<Data>, Input = SessionInput<Data>> {
  /** Where the session comes from: a source that can be written, or data that is only read (`null`: no session) */
  source: Input;

  /**
   * Whose session it is, e.g. the user's id. The same answer means the session was renewed; another one means it is
   * another session: its facets start anew, and no work of the old one is repeated with it.
   */
  identity: (data: Data) => string;

  /**
   * Gets new data for a session that was refused or is about to expire. `null` means the session is over. An error
   * means it is not known: the session stays, and the next use tries again.
   *
   * One renewal runs at a time, also across tabs when the source has a lock. Nothing is renewed while nobody uses
   * the session.
   *
   * @default the source's own `renew`; without one a refused session is over
   */
  renew?: (data: Data) => MaybeAsync<Data | null>;

  /**
   * When the data stops working, if that is known: a `Date` or milliseconds since the epoch. A session is then
   * renewed up to 30 seconds before it, when it is used, instead of after a refusal.
   */
  expiresAt?: (data: Data) => Date | number | null | undefined;

  /** The facets of the session, see {@link FacetSources}. Each is asked anew when the data changes */
  facets?: Facets & FacetSources<Data>;
}

/**
 * Options of `session.run()`
 */
export interface RunOptions<Result, Name extends string> {
  /**
   * What an error of the work says about the session: `'session'` when it is not accepted (it is renewed, and the
   * work is repeated once), a facet's name when that is missing (it turns `null`), or `undefined` for any other
   * error. The work then fails with its error.
   */
  refused?: (error: unknown) => MaybeAsync<'session' | Name | undefined>;

  /** What to do without a session, e.g. send the request without a token. By default it fails with `SessionMissing` */
  otherwise?: () => MaybeAsync<Result>;
}

/**
 * A session, made by `createSession`. Its methods may be passed around, they do not use `this`.
 */
export interface Session<Data, Facets extends FacetSources<never> = Record<never, never>> {
  /** The session now and after every change. The source is read on the first subscription, once for everybody */
  readonly state$: Observable<SessionState<Data, Facets>>;

  /** Whose session it is, `null` for none: emits once that is known, then only when it is somebody else's */
  readonly identity$: Observable<string | null>;

  /**
   * Does something that needs the session: waits until it is known, renews it first when it is about to expire, and
   * calls `work` with its data. When the work fails because the session was refused, it is renewed and the work is
   * called once more, but never with another identity.
   *
   * ```ts
   * session.run(({ token }) => print(file, token), {
   *   refused: error => (error instanceof TokenExpired ? 'session' : undefined),
   * });
   * ```
   *
   * @returns A cold Observable: the work begins with each subscription
   */
  run<Result>(work: (data: Data) => MaybeAsync<Result>, options?: RunOptions<Result, keyof Facets & string>): Observable<Result>;

  /** Somebody said that the session or a facet is not accepted: the session is renewed, a facet turns `null` */
  refuse(name: 'session' | (keyof Facets & string)): void;

  /** Reads the source again, e.g. after an error */
  retry(): void;

  /** Lets go of the source; the session does nothing after it. For a session that ends before the page does */
  dispose(): void;
}

/** A {@link Session} whose source can be written */
export interface WritableSession<Data, Facets extends FacetSources<never> = Record<never, never>> extends Session<Data, Facets> {
  /** Begins a session, or replaces the current one. Resolves once it is saved */
  start(data: Data): Promise<void>;

  /** Ends the session on this device. Resolves once it is gone; telling the server is up to the app */
  end(): Promise<void>;
}
