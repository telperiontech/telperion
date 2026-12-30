import { FakeLocks } from '@telperion/dom-utils/lock/testing';
import { currentValue } from '@telperion/rx-utils/current-value';
import { BehaviorSubject, defer, firstValueFrom, NEVER, type Observable, of, Subject, throwError } from 'rxjs';

import { createSession } from './create-session';
import type { SessionState } from './session.types';
import { SessionMissing } from './session-missing';
import type { SessionSource } from './session-source';

interface Grant {
  readonly user: string;
  readonly token: string;
  readonly until?: number;
}

/** A store that several sessions (tabs) share; it answers and tells asynchronously, as real ones do */
class Store {
  readonly saved$: BehaviorSubject<Grant | null>;

  constructor(saved: Grant | null = null) {
    this.saved$ = new BehaviorSubject(saved);
  }

  source(): SessionSource<Grant> {
    return { lock: 'session', data$: this.saved$, write: async data => this.saved$.next(data) };
  }
}

const ada: Grant = { user: 'ada', token: 'a1' };
const ada2: Grant = { user: 'ada', token: 'a2' };
const grace: Grant = { user: 'grace', token: 'g1' };
const identity = ({ user }: Grant) => user;

class Refused extends Error {}

const refused = (error: unknown) => (error instanceof Refused ? ('session' as const) : undefined);
/** Work the server only accepts with one of the tokens */
const accepted = (...tokens: string[]) => vi.fn(async ({ token }: Grant) => {
  if (!tokens.includes(token)) throw new Refused(token);

  return token;
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const now = <Data>(session: { state$: Observable<SessionState<Data, any>> }) => currentValue(session.state$, null)!;

describe('createSession', () => {
  beforeEach(() => vi.stubGlobal('navigator', { locks: new FakeLocks().context() }));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe('state', () => {
    it('is unknown until the source answers', async () => {
      const answer = Promise.withResolvers<Grant | null>();
      const session = createSession({ source: answer.promise, identity });

      expect(now(session)).toEqual({ status: 'unknown', error: null });
      answer.resolve(ada);
      await vi.waitFor(() => expect(now(session)).toEqual({ status: 'active', data: ada, identity: 'ada', facets: {}, error: null }));
    });

    it('takes a value, a stream and null', async () => {
      const grants = new BehaviorSubject<Grant | null>(null);
      const session = createSession({ source: grants, identity });

      await expect(firstValueFrom(createSession({ source: ada, identity }).identity$)).resolves.toBe('ada');
      expect(now(session)).toEqual({ status: 'none', ended: null, error: null });
      grants.next(ada);
      expect(now(session).status).toBe('active');
    });

    it('tells an error, which ends nothing, and reads again on retry', () => {
      const answers = [throwError(() => 'offline'), of(ada)];
      const reading = createSession({ source: { data$: defer(() => answers.shift()!), write: () => null } as SessionSource<Grant>, identity });

      expect(now(reading)).toEqual({ status: 'unknown', error: 'offline' });
      reading.retry();
      expect(now(reading).status).toBe('active');
    });

    it('takes data that has no identity for no session, and says why', async () => {
      const store = new Store({ version: 1 } as unknown as Grant);
      const strict = (grant: Grant) => grant.user.toUpperCase();
      const session = createSession({ source: store.source(), identity: strict });
      const ended = vi.fn();
      session.state$.subscribe({ error: ended });

      expect(now(session)).toEqual({ status: 'none', ended: null, error: expect.any(TypeError) });
      await expect(firstValueFrom(session.run(() => 'work', { otherwise: () => 'signed out' }))).resolves.toBe('signed out');
      await session.start(ada);
      expect(now(session)).toMatchObject({ status: 'active', identity: 'ADA', error: null });
      expect(ended).not.toHaveBeenCalled();
    });

    it('starts and ends, and says who ended it', async () => {
      const store = new Store();
      const [here, there] = [createSession({ source: store.source(), identity }), createSession({ source: store.source(), identity })];
      now(here);
      now(there);

      await here.start(ada);
      expect([now(here).status, now(there).status]).toEqual(['active', 'active']);

      await here.end();
      expect(now(here)).toEqual({ status: 'none', ended: 'here', error: null });
      expect(now(there)).toEqual({ status: 'none', ended: 'elsewhere', error: null });
    });

    it('keeps what was written before anybody looked, also in memory', async () => {
      const session = createSession({ source: new Store().source(), identity });

      await session.start(ada);
      expect(now(session)).toMatchObject({ status: 'active', data: ada });
    });

    it('rejects and stays when it cannot be written', async () => {
      const session = createSession({ source: { ...new Store(ada).source(), write: () => Promise.reject(new Error('full')) }, identity });

      await expect(session.end()).rejects.toThrow('full');
      expect(now(session).status).toBe('active');
    });

    it('tells whose it is only when that changes', async () => {
      const store = new Store();
      const session = createSession({ source: store.source(), identity });
      const identities: (string | null)[] = [];
      session.identity$.subscribe(value => identities.push(value));

      for (const grant of [ada, ada2, grace, null]) store.saved$.next(grant);
      expect(identities).toEqual([null, 'ada', 'grace', null]);
    });

    it('does nothing after dispose', () => {
      const store = new Store(ada);
      const session = createSession({ source: store.source(), identity });
      now(session);

      session.dispose();
      expect(store.saved$.observed).toBe(false);
    });
  });

  describe('run', () => {
    it('gives the data to the work, once per subscription', async () => {
      const session = createSession({ source: ada, identity });

      await expect(firstValueFrom(session.run(({ token }) => token))).resolves.toBe('a1');
    });

    it('fails without a session, or does something else', async () => {
      const session = createSession({ source: null as Grant | null, identity });

      await expect(firstValueFrom(session.run(({ token }) => token))).rejects.toBeInstanceOf(SessionMissing);
      await expect(firstValueFrom(session.run(({ token }) => token, { otherwise: () => 'plain' }))).resolves.toBe('plain');
    });

    it('renews once for all work that is refused, and repeats it', async () => {
      const store = new Store(ada);
      const renew = vi.fn(async () => ada2);
      const session = createSession({ source: store.source(), identity, renew });
      const work = accepted('a2');

      await expect(Promise.all([1, 2, 3].map(() => firstValueFrom(session.run(work, { refused }))))).resolves.toEqual(['a2', 'a2', 'a2']);
      expect(renew).toHaveBeenCalledExactlyOnceWith(ada);
      expect(store.saved$.value).toEqual(ada2);
    });

    it('renews once across tabs', async () => {
      const store = new Store(ada);
      const renew = vi.fn(async () => ada2);
      const tabs = [1, 2].map(() => createSession({ source: store.source(), identity, renew }));

      await Promise.all(tabs.map(tab => firstValueFrom(tab.run(accepted('a2'), { refused }))));
      expect(renew).toHaveBeenCalledOnce();
    });

    it('fails with the refusal when the session is over', async () => {
      const session = createSession({ source: new Store(ada).source(), identity, renew: () => null });

      await expect(firstValueFrom(session.run(accepted(), { refused }))).rejects.toBeInstanceOf(Refused);
      expect(now(session)).toEqual({ status: 'none', ended: 'refused', error: null });
    });

    it('ends a refused session that cannot be renewed', async () => {
      const session = createSession({ source: new Store(ada).source(), identity });

      await expect(firstValueFrom(session.run(accepted(), { refused }))).rejects.toBeInstanceOf(Refused);
      expect(now(session)).toMatchObject({ status: 'none', ended: 'refused' });
    });

    it('stays when the renewal fails, and tries again with the next work', async () => {
      const renew = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(ada2);
      const session = createSession({ source: new Store(ada).source(), identity, renew });

      await expect(firstValueFrom(session.run(accepted('a2'), { refused }))).rejects.toThrow('offline');
      expect(now(session)).toMatchObject({ status: 'active', data: ada, error: new Error('offline') });

      await expect(firstValueFrom(session.run(accepted('a2'), { refused }))).resolves.toBe('a2');
      expect(now(session)).toMatchObject({ status: 'active', data: ada2, error: null });
    });

    it('repeats only once, and does not end a session that was just renewed', async () => {
      const renew = vi.fn(async () => ada2);
      const session = createSession({ source: new Store(ada).source(), identity, renew });
      const work = accepted();

      await expect(firstValueFrom(session.run(work, { refused }))).rejects.toBeInstanceOf(Refused);
      expect([work.mock.calls.length, renew.mock.calls.length, now(session).status]).toEqual([2, 1, 'active']);
    });

    it('is never repeated with another identity', async () => {
      const store = new Store(ada);
      const session = createSession({ source: store.source(), identity, renew: async () => ada2 });
      const work = vi.fn(async () => {
        store.saved$.next(grace);

        throw new Refused();
      });

      await expect(firstValueFrom(session.run(work, { refused }))).rejects.toBeInstanceOf(Refused);
      expect(work).toHaveBeenCalledOnce();
      expect(store.saved$.value).toBe(grace);
    });

    it('does not save a renewal of a session that was ended meanwhile', async () => {
      const store = new Store(ada);
      const renewed = Promise.withResolvers<Grant>();
      const session = createSession({ source: store.source(), identity, renew: () => renewed.promise });
      const outcome = firstValueFrom(session.run(accepted('a2'), { refused })).catch((error: unknown) => error);
      await new Promise(resolve => setTimeout(resolve, 10));

      await session.end();
      renewed.resolve(ada2);

      expect(await outcome).toBeInstanceOf(Refused);
      expect(store.saved$.value).toBeNull();
      expect(now(session)).toMatchObject({ status: 'none', ended: 'here' });
    });

    it('saves a renewal nobody waits for any more', async () => {
      const store = new Store(ada);
      const renewed = Promise.withResolvers<Grant>();
      const session = createSession({ source: store.source(), identity, renew: () => renewed.promise });
      const running = session.run(accepted('a2'), { refused }).subscribe();
      await new Promise(resolve => setTimeout(resolve, 10));

      running.unsubscribe();
      renewed.resolve(ada2);
      await vi.waitFor(() => expect(store.saved$.value).toEqual(ada2));
    });

    it('lets go of a renewal without an answer', async () => {
      vi.useFakeTimers();

      const session = createSession({ source: new Store(ada).source(), identity, renew: () => NEVER });
      const outcome = firstValueFrom(session.run(accepted(), { refused })).catch((error: Error) => error.name);

      await vi.advanceTimersByTimeAsync(30_001);
      expect(await outcome).toBe('TimeoutError');
      expect(now(session).status).toBe('active');
    });
  });

  describe('expiresAt', () => {
    const expiresAt = ({ until }: Grant) => until;
    const soon = (ms: number): Grant => ({ ...ada, until: Date.now() + ms });

    it('renews before the work when the data is about to expire', async () => {
      const renew = vi.fn(async () => ({ ...ada2, until: Date.now() + 600_000 }));
      const session = createSession({ source: new Store(soon(10_000)).source(), identity, renew, expiresAt });
      const work = accepted('a2');

      await firstValueFrom(session.run(work, { refused }));
      await firstValueFrom(session.run(work, { refused }));
      expect([work.mock.calls.length, renew.mock.calls.length]).toEqual([2, 1]);
    });

    it('uses data to its end when it cannot be renewed now', async () => {
      const renew = () => Promise.reject(new Error('offline'));
      const run = (ms: number) => firstValueFrom(createSession({ source: new Store(soon(ms)).source(), identity, renew, expiresAt }).run(accepted('a1'), { refused }));

      await expect(run(10_000)).resolves.toBe('a1');
      await expect(run(-1)).rejects.toThrow('offline');
    });

    it('ends expired data that has no renewal, not a moment before', async () => {
      const open = (ms: number) => createSession({ source: new Store(soon(ms)).source(), identity, expiresAt });
      const [good, expired] = [open(10_000), open(-1)];

      await expect(firstValueFrom(good.run(accepted('a1')))).resolves.toBe('a1');
      await expect(firstValueFrom(expired.run(accepted('a1')))).rejects.toBeInstanceOf(SessionMissing);
      expect(now(expired)).toMatchObject({ status: 'none', ended: 'refused' });
    });
  });

  describe('facets', () => {
    it('are unknown, then what they answer, whatever the form', async () => {
      const plan = new Subject<{ name: string } | null>();
      const session = createSession({
        source: ada,
        identity,
        facets: { fixed: () => ({ on: true }), later: async () => null, plan: () => plan },
      });

      await vi.waitFor(() => expect(now(session)).toMatchObject({ facets: { fixed: { on: true }, later: null } }));

      const state = await firstValueFrom(session.state$);
      expect(state.status === 'active' && state.facets.plan).toBeUndefined();
      plan.next({ name: 'Pro' });
      expect(await firstValueFrom(session.state$)).toMatchObject({ facets: { plan: { name: 'Pro' } } });
    });

    it('stay during a renewal until they answer again, and are gone with another identity', () => {
      const store = new Store(ada);
      const answers = new Subject<object | null>();
      const session = createSession({ source: store.source(), identity, facets: { plan: () => answers } });
      now(session);
      answers.next({ name: 'Pro' });

      store.saved$.next(ada2);
      expect(now(session)).toMatchObject({ data: ada2, facets: { plan: { name: 'Pro' } } });
      store.saved$.next(grace);
      expect(now(session)).toMatchObject({ data: grace, facets: {} });
    });

    it('turn null when refused by hand or by work, which is not repeated', async () => {
      const session = createSession({ source: new Store(ada).source(), identity, facets: { recent: () => ({}), plan: () => ({}) } });
      const work = vi.fn(async () => Promise.reject(new Error('sign in again')));

      await vi.waitFor(() => expect(now(session)).toMatchObject({ facets: { recent: {}, plan: {} } }));
      session.refuse('plan');
      await expect(firstValueFrom(session.run(work, { refused: () => 'recent' }))).rejects.toThrow('sign in again');
      expect(now(session)).toMatchObject({ status: 'active', facets: { recent: null, plan: null } });
      expect(work).toHaveBeenCalledOnce();
    });
  });

  it('refuse(session) renews it', async () => {
    const session = createSession({ source: new Store(ada).source(), identity, renew: async () => ada2 });

    session.refuse('session');
    await vi.waitFor(() => expect(now(session)).toMatchObject({ data: ada2 }));
  });

  it('tells every subscriber in order, also when one of them causes a change', async () => {
    const session = createSession({ source: ada, identity, facets: { plan: () => ({ on: true }) } });
    const seen: unknown[] = [];
    session.state$.subscribe(state => state.status === 'active' && state.facets.plan && session.refuse('plan'));
    session.state$.subscribe(state => seen.push(state.status === 'active' ? state.facets.plan : state.status));

    await vi.waitFor(() => expect(seen).toHaveLength(4));
    expect(seen).toEqual(['unknown', undefined, { on: true }, null]);
  });
});
