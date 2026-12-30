import { config, NEVER, startWith, Subject, switchMap } from 'rxjs';

import type { MfeBootstrap, MfeRemoteModule, MfeUnmount } from './contract';
import { type MfeState, mountMfe } from './mount-mfe';

/** Lets pending promises and their callbacks run */
const flush = () => new Promise<void>(resolve => setTimeout(resolve));

/** A remote whose load and start the test settles by hand */
function fakeRemote() {
  const module = Promise.withResolvers<MfeRemoteModule<string>>();
  const app = Promise.withResolvers<MfeUnmount>();
  const unmount = vi.fn<MfeUnmount>();
  const bootstrap = vi.fn<MfeBootstrap<string>>(() => app.promise);

  return {
    unmount,
    bootstrap,
    load: vi.fn(() => module.promise),
    loaded: () => (module.resolve({ bootstrap }), flush()),
    unreachable: () => (module.reject(new Error('offline')), flush()),
    started: () => (app.resolve(unmount), flush()),
    broken: () => (app.reject(new Error('broken')), flush()),
  };
}

describe('mountMfe', () => {
  let host: HTMLElement;
  let states: MfeState[];
  const shell = { basePath: '/calendar', navigation: { url$: NEVER, navigate: async () => true }, setTitle: () => undefined };
  const mount = ({ load }: Pick<ReturnType<typeof fakeRemote>, 'load'>) => mountMfe({ ...shell, load, host, contexts: { 1: () => 'services' } });
  const statuses = () => states.map(({ status }) => status);
  const collect = (state: MfeState) => void states.push(state);

  beforeEach(() => {
    host = document.createElement('main');
    host.append('kept');
    states = [];
  });

  afterEach(() => {
    config.onUnhandledError = null;
    // Whatever happened, only the host's own content stays
    expect(host.childNodes).toHaveLength(1);
    expect(host.textContent).toBe('kept');
  });

  it('loads nothing before it is subscribed', () => {
    const remote = fakeRemote();

    mount(remote);

    expect(remote.load).not.toHaveBeenCalled();
  });

  it('starts the remote in a box of its own with the base path and the context', async () => {
    const remote = fakeRemote();
    const subscription = mount(remote).subscribe(collect);

    expect(statuses()).toEqual(['loading']);
    await remote.loaded();
    expect(statuses()).toEqual(['loading']);
    await remote.started();
    expect(statuses()).toEqual(['loading', 'ready']);

    const [box, props] = remote.bootstrap.mock.lastCall!;

    expect(box.parentElement).toBe(host);
    expect(box.style.display).toBe('contents');
    expect(props).toMatchObject({ basePath: '/calendar', context: 'services' });
    subscription.unsubscribe();
  });

  it('unmounts once and synchronously, while the box is still in the page', async () => {
    const remote = fakeRemote();
    const boxes: number[] = [];

    remote.unmount.mockImplementation(() => void boxes.push(host.childElementCount));

    const subscription = mount(remote).subscribe();

    await remote.loaded();
    await remote.started();
    subscription.unsubscribe();
    expect(boxes).toEqual([1]);
    expect(host.childElementCount).toBe(0);

    await flush();
    expect(remote.unmount).toHaveBeenCalledTimes(1);
  });

  it('takes modules and apps that are there right away', async () => {
    const unmount = vi.fn();
    const subscription = mountMfe({ ...shell, load: () => ({ bootstrap: () => unmount }), host, contexts: { 1: () => null } }).subscribe(collect);

    await flush();
    expect(statuses()).toEqual(['loading', 'ready']);
    subscription.unsubscribe();
    expect(unmount).toHaveBeenCalledTimes(1);
  });

  it('never starts a remote whose subscriber left while it was loading', async () => {
    const remote = fakeRemote();

    mount(remote).subscribe().unsubscribe();
    await remote.loaded();

    expect(remote.bootstrap).not.toHaveBeenCalled();
  });

  it('unmounts a remote that comes up after its subscriber left', async () => {
    const remote = fakeRemote();
    const subscription = mount(remote).subscribe(collect);

    await remote.loaded();
    subscription.unsubscribe();
    expect(host.childElementCount).toBe(0);
    expect(remote.unmount).not.toHaveBeenCalled();

    await remote.started();
    expect(remote.unmount).toHaveBeenCalledTimes(1);
    expect(statuses()).toEqual(['loading']);
  });

  it('keeps a late remote away from its successor', async () => {
    const [first, second] = [fakeRemote(), fakeRemote()];
    const remotes = new Subject<typeof first>();
    const subscription = remotes.pipe(switchMap(mount)).subscribe(collect);

    remotes.next(first);
    await first.loaded();

    const firstBox = host.lastElementChild;

    remotes.next(second);
    await second.loaded();
    await second.started();
    await first.started();

    expect(first.unmount).toHaveBeenCalledTimes(1);
    expect(second.unmount).not.toHaveBeenCalled();
    expect(host.childElementCount).toBe(1);
    expect(host.lastElementChild).not.toBe(firstBox);
    expect(statuses()).toEqual(['loading', 'loading', 'ready']);
    subscription.unsubscribe();
    expect(second.unmount).toHaveBeenCalledTimes(1);
  });

  it('gives a failed load as a state', async () => {
    const remote = fakeRemote();

    mount(remote).subscribe(collect);
    await remote.unreachable();

    expect(states).toEqual([{ status: 'loading' }, { status: 'error', error: new Error('offline') }]);
  });

  it('gives a failed start as a state and removes its box', async () => {
    const remote = fakeRemote();

    mount(remote).subscribe(collect);
    await remote.loaded();
    await remote.broken();

    expect(states).toEqual([{ status: 'loading' }, { status: 'error', error: new Error('broken') }]);
    expect(remote.bootstrap).toHaveBeenCalledTimes(1);
  });

  it('mounts again on a new subscription, e.g. to retry', async () => {
    const [broken, healthy] = [fakeRemote(), fakeRemote()];
    const load = vi.fn(healthy.load).mockImplementationOnce(broken.load);
    const retry = new Subject<void>();
    const subscription = retry.pipe(startWith(null), switchMap(() => mount({ load }))).subscribe(collect);

    await broken.unreachable();
    retry.next();
    await healthy.loaded();
    await healthy.started();

    expect(statuses()).toEqual(['loading', 'error', 'loading', 'ready']);
    subscription.unsubscribe();
  });

  it('reports a failing unmount as an unhandled error', async () => {
    const remote = fakeRemote();
    const unhandled = (config.onUnhandledError = vi.fn());
    const subscription = mount(remote).subscribe();

    remote.unmount.mockRejectedValue(new Error('stuck'));
    await remote.loaded();
    await remote.started();
    subscription.unsubscribe();
    await flush();
    await flush();

    expect(unhandled.mock.calls).toEqual([[new Error('stuck')]]);
  });
});
