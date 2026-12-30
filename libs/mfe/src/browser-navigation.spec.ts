import type { Subscription } from 'rxjs';

import { browserNavigation } from './browser-navigation';

describe('browserNavigation', () => {
  const subscriptions: Subscription[] = [];
  const watch = () => {
    const seen: string[] = [];

    subscriptions.push(browserNavigation().url$.subscribe(url => seen.push(url)));

    return seen;
  };

  beforeEach(() => history.replaceState(null, '', '/start?a=1#b'));

  afterEach(() => {
    subscriptions.splice(0).forEach(subscription => subscription.unsubscribe());
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('gives the address at once, and after every navigation', async () => {
    const seen = watch();

    await browserNavigation().navigate('/mail/7?c=2#d');
    expect(seen).toEqual(['/start?a=1#b', '/mail/7?c=2#d']);
    expect(location.pathname).toBe('/mail/7');
  });

  it('follows Back', async () => {
    const seen = watch();

    await browserNavigation().navigate('/mail');
    history.back();
    await vi.waitFor(() => expect(seen).toEqual(['/start?a=1#b', '/mail', '/start?a=1#b']));
  });

  it('adds an entry, or replaces the current one', async () => {
    const [push, replace] = [vi.spyOn(history, 'pushState'), vi.spyOn(history, 'replaceState')];

    await browserNavigation().navigate('/a', { replace: true });
    expect([push.mock.calls.length, replace.mock.calls.length]).toEqual([0, 1]);
    await browserNavigation().navigate('/b');
    expect([push.mock.calls.length, replace.mock.calls.length]).toEqual([1, 1]);
  });

  it('changes nothing for the address the page is at', async () => {
    const { length } = history;
    const seen = watch();

    await expect(browserNavigation().navigate('/start?a=1#b')).resolves.toBe(true);
    expect(history).toHaveLength(length);
    expect(seen).toEqual(['/start?a=1#b']);
  });

  it('hears an address the shell wrote where the browser tells of it', () => {
    const navigation = new EventTarget();

    vi.stubGlobal('navigation', navigation);

    const seen = watch();

    history.pushState(null, '', '/settings');
    navigation.dispatchEvent(new Event('currententrychange'));
    expect(seen).toEqual(['/start?a=1#b', '/settings']);
  });

  it.each(['/files/a.pdf', 'https://example.com/'])('loads %s, which is no page of the app, as a document', async url => {
    const assign = vi.fn();

    vi.stubGlobal('location', { href: 'http://localhost:3000/start', origin: 'http://localhost:3000', assign });

    await expect(browserNavigation({ isPage: ({ pathname }) => !pathname.startsWith('/files/') }).navigate(url)).resolves.toBe(false);
    expect(assign.mock.calls).toEqual([[new URL(url, 'http://localhost:3000').href]]);
  });
});
