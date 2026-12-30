// @vitest-environment jsdom
import { FakeLocks } from '@telperion/dom-utils/lock/testing';
import { MemoryStorage } from '@telperion/reactive-storage/memory-storage';
import { ReactiveWebStorage } from '@telperion/reactive-storage/reactive-web-storage';
import { currentValue } from '@telperion/rx-utils/current-value';

import { cookieSession } from './cookie-session';
import { createSession } from './create-session';
import { storedSession } from './stored-session';

interface Grant {
  readonly user: string;
  readonly token: string;
}

const ada: Grant = { user: 'ada', token: 'a1' };
const grace: Grant = { user: 'grace', token: 'g1' };
const identity = ({ user }: Grant) => user;
const settled = () => new Promise(resolve => setTimeout(resolve, 30));

describe('session sources', () => {
  beforeEach(() => vi.stubGlobal('navigator', { locks: new FakeLocks().context() }));
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  describe('storedSession', () => {
    it('keeps the session in the store and shares it', async () => {
      const web = new MemoryStorage();
      const open = () => createSession({ source: storedSession<Grant>(new ReactiveWebStorage(web, 'app'), 'session'), identity });
      const [one, other] = [open(), open()];
      other.state$.subscribe();

      await one.start(ada);
      expect(JSON.parse(web.getItem('app/session')!)).toEqual(ada);
      await vi.waitFor(() => expect(currentValue(other.state$, null)).toMatchObject({ status: 'active', data: ada }));

      await one.end();
      expect(web.length).toBe(0);
      expect(currentValue(one.state$, null)).toMatchObject({ status: 'none', ended: 'here' });
      expect(currentValue(other.state$, null)).toMatchObject({ status: 'none', ended: 'elsewhere' });
    });

    it('finds what it missed when the page wakes up', async () => {
      const web = new MemoryStorage();
      const session = createSession({ source: storedSession<Grant>(new ReactiveWebStorage(web, 'app'), 'session'), identity });
      session.state$.subscribe();
      await session.start(ada);

      web.removeItem('app/session');
      await settled();
      expect(currentValue(session.state$, null)).toMatchObject({ status: 'active' });

      window.dispatchEvent(new Event('pageshow'));
      await vi.waitFor(() => expect(currentValue(session.state$, null)).toMatchObject({ status: 'none', ended: 'elsewhere' }));
    });
  });

  describe('cookieSession', () => {
    /** The browser's cookie, and tabs that ask for its session. What a tab writes to localStorage is told to the others */
    const browser = (cookie: Grant | null) => {
      const server = { cookie, asked: 0 };
      const ask = async () => {
        server.asked++;

        return server.cookie;
      };
      const tab = () => {
        const session = createSession({ source: cookieSession({ ask, mark: 'app' }), identity });
        session.state$.subscribe();

        return { end: session.end, start: session.start, now: () => currentValue(session.state$, null) };
      };

      return { server, tab };
    };

    it('asks once per page load and keeps no token in localStorage', async () => {
      const { server, tab } = browser(ada);
      const { now } = tab();

      await vi.waitFor(() => expect(now()).toMatchObject({ status: 'active', data: ada }));
      await settled();
      expect(server.asked).toBe(1);
      expect(localStorage.getItem('app/session-identity')).toBe('"ada"');
    });

    it('ends in every tab, without asking', async () => {
      const { server, tab } = browser(ada);
      const [one, other] = [tab(), tab()];
      await settled();

      await one.end();
      await settled();
      expect([one.now(), other.now()]).toMatchObject([{ status: 'none', ended: 'here' }, { status: 'none', ended: 'elsewhere' }]);
      expect(server.asked).toBe(2);
    });

    it('asks again when somebody else signed in in another tab', async () => {
      const { server, tab } = browser(ada);
      const one = tab();
      await settled();

      server.cookie = grace;

      const other = tab();
      await vi.waitFor(() => expect(one.now()).toMatchObject({ status: 'active', data: grace }));
      expect(other.now()).toMatchObject({ data: grace });
      await settled();
      expect(server.asked).toBe(3);
    });

    it('drops an answer that was asked for before a start', async () => {
      const { tab } = browser(null);
      const one = tab();

      await one.start(ada);
      await settled();
      expect(one.now()).toMatchObject({ status: 'active', data: ada });
    });
  });
});
