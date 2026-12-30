import { colorScheme } from '@telperion/dom-utils/style/color-scheme';
import { BehaviorSubject, EMPTY, type Subscription } from 'rxjs';

import type { MfeBootstrap, MfeNavigation, MfeProps, MfeRemoteModule, MfeUnmount } from './contract';
import { MfeContractError, MfeStylesError, MfeTimeoutError } from './errors';
import { type MfeMount, type MfeState, mountMfe, type MountMfeOptions } from './mount-mfe';

// jsdom has no `color-scheme`; it has specs of its own in real browsers
vi.mock('@telperion/dom-utils/style/color-scheme', () => ({ colorScheme: vi.fn(() => scheme$) }));

const scheme$ = new BehaviorSubject('light');

/** A shell that serves any versions, all with a string */
type Options = MountMfeOptions<Record<number, string>>;

/** Lets pending promises and their callbacks run */
const flush = () => new Promise<void>(resolve => setTimeout(resolve));

describe('mountMfe: what a remote gets from the shell', () => {
  let host: HTMLElement;
  let states: MfeState[];
  let props: MfeProps<string>;
  let box: HTMLElement;
  let subscription: Subscription;
  const url$ = new BehaviorSubject('/calendar');
  const navigate = vi.fn<MfeNavigation['navigate']>();
  const setTitle = vi.fn<(title: string) => void>();
  const unmount = vi.fn<MfeUnmount>();
  const bootstrap: MfeBootstrap<string> = (element, given) => {
    [box, props] = [element, given];

    return unmount;
  };
  const options = { basePath: '/calendar', navigation: { url$, navigate }, setTitle, load: () => ({ bootstrap }), contexts: { 1: () => 'services' } };
  const mount = (changes: Partial<Options> = {}) => {
    subscription = mountMfe({ ...options, host, ...changes }).subscribe(state => states.push(state));

    return flush();
  };
  const error = () => (states.at(-1) as { error?: unknown }).error;

  beforeEach(() => {
    host = document.body.appendChild(document.createElement('main'));
    states = [];
    url$.next('/calendar');
    navigate.mockReset().mockResolvedValue(true);
    setTitle.mockReset();
    unmount.mockReset();
  });

  afterEach(() => {
    subscription.unsubscribe();
    expect(host.childElementCount).toBe(0);
    expect(document.querySelectorAll('link')).toHaveLength(0);
    document.body.replaceChildren();
    document.documentElement.removeAttribute('lang');
  });

  describe('address bar', () => {
    it('gives the addresses below the base path, until the remote is gone', async () => {
      const seen: string[] = [];
      const complete = vi.fn();

      await mount();
      props.navigation.url$.subscribe({ next: url => seen.push(url), complete });
      ['/calendar/5?view=week#today', '/calendars', '/', '/calendar?a=1', '/calendar/'].forEach(url => url$.next(url));
      expect(seen).toEqual(['/calendar', '/calendar/5?view=week#today', '/calendar?a=1', '/calendar/']);

      subscription.unsubscribe();
      expect(complete).toHaveBeenCalledTimes(1);
    });

    it('compares addresses as the address bar has them', async () => {
      const seen: string[] = [];

      await mount({ basePath: '/takvim/ş' });
      props.navigation.url$.subscribe(url => seen.push(url));
      url$.next('/takvim/%C5%9F/5');
      expect(seen).toEqual(['/takvim/%C5%9F/5']);
    });

    it('asks the shell to navigate, and gives its answer', async () => {
      await mount();
      await expect(props.navigation.navigate('/settings', { replace: true })).resolves.toBe(true);
      expect(navigate.mock.calls).toEqual([['/settings', { replace: true }]]);

      navigate.mockResolvedValue(false);
      await expect(props.navigation.navigate('/settings')).resolves.toBe(false);
    });

    it('neither navigates nor names the page for a remote that is gone', async () => {
      await mount();
      props.setTitle('Week');
      subscription.unsubscribe();
      props.setTitle('Late');

      await expect(props.navigation.navigate('/calendar/5')).resolves.toBe(false);
      expect(navigate).not.toHaveBeenCalled();
      expect(setTitle.mock.calls).toEqual([['Week']]);
    });

    it('gives a part of another page every address, and ignores its title', async () => {
      const seen: string[] = [];

      await mount({ part: true });
      props.navigation.url$.subscribe(url => seen.push(url));
      url$.next('/mail/7');
      props.setTitle('Week');
      expect(seen).toEqual(['/calendar', '/mail/7']);
      expect(setTitle).not.toHaveBeenCalled();
    });
  });

  describe('plain links', () => {
    const click = (element: Element) => element.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));

    it('go through the shell', async () => {
      await mount();
      box.innerHTML = '<a href="/mail/7?a=1#b"><b>Mail</b></a>';

      expect(click(box.querySelector('b')!)).toBe(false);
      expect(navigate.mock.calls.map(([url]) => url)).toEqual(['/mail/7?a=1#b']);
    });

    it('leave a link to the remote that handles it on its own element', async () => {
      await mount();
      box.innerHTML = '<a href="/calendar/5">5</a>';
      box.addEventListener('click', event => event.preventDefault());
      click(box.firstElementChild!);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('leave the links of the shell alone', async () => {
      await mount();

      const link = Object.assign(document.createElement('a'), { href: '/mail' });

      // jsdom cannot navigate
      link.addEventListener('click', event => event.stopPropagation());
      host.prepend(link);
      host.addEventListener('click', event => event.preventDefault(), { capture: true, once: true });
      click(link);
      expect(navigate).not.toHaveBeenCalled();
      link.remove();
    });
  });

  describe('theme and language', () => {
    it('are those of the page around the remote', async () => {
      const languages: string[] = [];
      const themes: string[] = [];

      document.documentElement.lang = 'en';
      await mount();
      props.language$.subscribe(language => languages.push(language));
      props.theme$.subscribe(theme => themes.push(theme));
      document.documentElement.lang = 'tr';
      scheme$.next('dark');
      await flush();
      expect(languages).toEqual(['en', 'tr']);
      expect(themes).toEqual(['light', 'dark']);

      subscription.unsubscribe();
      document.documentElement.lang = 'de';
      scheme$.next('light');
      await flush();
      expect(languages).toEqual(['en', 'tr']);
      expect(themes).toEqual(['light', 'dark']);
    });

    // It puts an element there, and a framework may clear the remote's own
    it('looks for the theme beside the remote', async () => {
      await mount();
      expect(colorScheme).toHaveBeenLastCalledWith(host);
    });
  });

  describe('versions of the contract', () => {
    it('gives a remote the context of its version, and makes no other', async () => {
      const contexts = { 1: vi.fn(() => 'old'), 2: vi.fn(async () => 'new') };

      await mount({ contexts, load: () => ({ bootstrap, contract: 2 }) });
      expect(props.context).toBe('new');
      expect(contexts[1]).not.toHaveBeenCalled();
      subscription.unsubscribe();

      await mount({ contexts });
      expect(props.context).toBe('old');
    });

    it('does not start one that asks for a version the shell does not serve', async () => {
      const start = vi.fn(bootstrap);

      await mount({ load: () => ({ bootstrap: start, contract: 3 }) });
      expect(error()).toEqual(new MfeContractError(3, [1]));
      expect(start).not.toHaveBeenCalled();
    });

    it('lets the compiler match a remote with the versions', () => {
      const remote: MfeRemoteModule<{ user: string }> = { bootstrap: () => unmount };
      const shell = { ...options, host, load: () => remote };

      mountMfe({ ...shell, contexts: { 1: () => ({ user: 'Ada', locale: 'en' }), 2: () => 7 } });
      // @ts-expect-error No version has a user
      mountMfe({ ...shell, contexts: { 1: () => ({ locale: 'en' }) } });
      subscription = EMPTY.subscribe();
    });

    it('makes a context for the mount, which ends with it', async () => {
      const make = vi.fn((_: MfeMount) => 'services');

      await mount({ contexts: { 1: make } });

      const [{ host: element, basePath, signal }] = make.mock.lastCall!;

      expect([element, basePath, signal.aborted]).toEqual([box, '/calendar', false]);
      subscription.unsubscribe();
      expect(signal.aborted).toBe(true);
    });

    it('does not start a remote whose subscriber left while its context was made', async () => {
      const start = vi.fn(bootstrap);
      const context = Promise.withResolvers<string>();

      await mount({ load: () => ({ bootstrap: start }), contexts: { 1: () => context.promise } });
      subscription.unsubscribe();
      context.resolve('late');
      await flush();
      expect(start).not.toHaveBeenCalled();
    });
  });

  describe('styles', () => {
    const styles = ['a', 'b'].map(name => new URL(`https://calendar.example.com/${name}.css`));
    const links = () => [...document.head.querySelectorAll('link')];
    const load = (start = bootstrap) => () => ({ bootstrap: start, styles });

    it('are in the page before the remote starts, and leave with it', async () => {
      const start = vi.fn(bootstrap);

      await mount({ load: load(start) });
      expect(links().map(({ rel, href, crossOrigin }) => [rel, href, crossOrigin])).toEqual(styles.map(({ href }) => ['stylesheet', href, 'anonymous']));

      links()[0].dispatchEvent(new Event('load'));
      await flush();
      expect(start).not.toHaveBeenCalled();
      links()[1].dispatchEvent(new Event('load'));
      await flush();
      expect(states.at(-1)).toEqual({ status: 'ready' });

      unmount.mockImplementation(() => expect(links()).toHaveLength(2));
      subscription.unsubscribe();
      expect(unmount).toHaveBeenCalledTimes(1);
      expect(links()).toHaveLength(0);
    });

    it('leave when the person does while they load', async () => {
      await mount({ load: load() });
      subscription.unsubscribe();
      expect(links()).toHaveLength(0);
    });

    it('fail the mount when one does not load', async () => {
      await mount({ load: load() });
      links()[1].dispatchEvent(new Event('error'));
      expect(error()).toEqual(new MfeStylesError(styles[1].href));
      expect(links()).toHaveLength(0);
    });

    it('go into the shadow root the remote is in', async () => {
      const root = document.body.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
      const inside = root.appendChild(document.createElement('main'));

      await mount({ host: inside, load: load() });
      expect(links()).toHaveLength(0);
      expect(root.querySelectorAll('link')).toHaveLength(2);
      subscription.unsubscribe();
      expect(root.querySelectorAll('link')).toHaveLength(0);
    });
  });

  describe('time limit', () => {
    it('fails a remote that is not up in time, and takes it down when it is', async () => {
      const app = Promise.withResolvers<MfeUnmount>();

      await mount({ load: () => ({ bootstrap: () => app.promise }), timeLimit: 10 });
      await vi.waitFor(() => expect(error()).toEqual(new MfeTimeoutError(10)));
      expect(host.childElementCount).toBe(0);
      app.resolve(unmount);
      await flush();
      expect(unmount).toHaveBeenCalledTimes(1);
    });

    it('is over once the remote is up, and may be none', async () => {
      await mount({ timeLimit: 10 });
      await new Promise(resolve => setTimeout(resolve, 30));
      expect(states.at(-1)).toEqual({ status: 'ready' });
      subscription.unsubscribe();

      await mount({ timeLimit: Infinity });
      expect(states.at(-1)).toEqual({ status: 'ready' });
    });
  });

  describe('signal of load', () => {
    const signalOf = async (changes: Partial<Options> = {}, module = { bootstrap }) => {
      const load = vi.fn((_: AbortSignal) => module);

      await mount({ ...changes, load });

      return load.mock.lastCall![0];
    };

    it('says what the mount failed with', async () => {
      const broken = new Error('broken');
      const signal = await signalOf({}, { bootstrap: () => Promise.reject(broken) });

      expect((signal.reason as Error).cause).toBe(broken);
    });

    it('only ends when the person leaves', async () => {
      const signal = await signalOf();

      expect(signal.aborted).toBe(false);
      subscription.unsubscribe();
      expect(signal.reason).toMatchObject({ name: 'AbortError' });
    });
  });
});
