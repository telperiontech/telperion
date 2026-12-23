import { config, firstValueFrom, Subject, switchMap } from 'rxjs';

import { acquire } from './acquire';

/** Lets pending promises and their callbacks run */
const flush = () => new Promise<void>(resolve => setTimeout(resolve));

/** A resource whose creation the test settles by hand */
function pending<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe('acquire', () => {
  afterEach(() => {
    config.onUnhandledError = null;
  });

  it('creates nothing before it is subscribed', () => {
    const create = jest.fn(() => 'resource');

    acquire(create, jest.fn());

    expect(create).not.toHaveBeenCalled();
  });

  it('emits the resource, stays open and releases it once, synchronously', async () => {
    const release = jest.fn();
    const observer = { next: jest.fn(), complete: jest.fn() };
    const subscription = acquire(() => Promise.resolve('resource'), release).subscribe(observer);

    await flush();

    expect(observer.next.mock.calls).toEqual([['resource']]);
    expect(observer.complete).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();

    subscription.unsubscribe();

    expect(release.mock.calls).toEqual([['resource']]);

    subscription.unsubscribe();
    await flush();

    expect(release).toHaveBeenCalledTimes(1);
  });

  it('takes a resource that is there right away', async () => {
    const release = jest.fn();

    await expect(firstValueFrom(acquire(() => 'resource', release))).resolves.toBe('resource');
    expect(release.mock.calls).toEqual([['resource']]);
  });

  it('releases a resource that arrives after unsubscribing, without emitting it', async () => {
    const { promise, resolve } = pending<string>();
    const release = jest.fn();
    const next = jest.fn();

    acquire(() => promise, release).subscribe(next).unsubscribe();
    await flush();

    expect(release).not.toHaveBeenCalled();

    resolve('late');
    await flush();

    expect(release.mock.calls).toEqual([['late']]);
    expect(next).not.toHaveBeenCalled();
  });

  it('aborts the signal on unsubscribe', async () => {
    const signals: AbortSignal[] = [];
    const subscription = acquire(signal => signals.push(signal), jest.fn()).subscribe();

    await flush();
    expect(signals.map(({ aborted }) => aborted)).toEqual([false]);

    subscription.unsubscribe();
    expect(signals.map(({ aborted }) => aborted)).toEqual([true]);
  });

  it.each([
    ['throws', () => { throw new Error('no device'); }],
    ['rejects', () => Promise.reject(new Error('no device'))],
  ])('errors when create %s, with nothing to release', async (_, create) => {
    const release = jest.fn();

    await expect(firstValueFrom(acquire<string>(create, release))).rejects.toThrow('no device');
    await flush();

    expect(release).not.toHaveBeenCalled();
  });

  it('drops a creation that fails after unsubscribing', async () => {
    const { promise, reject } = pending<string>();
    const unhandled = (config.onUnhandledError = jest.fn());

    acquire(() => promise, jest.fn()).subscribe().unsubscribe();
    reject(new Error('aborted'));
    await flush();

    expect(unhandled).not.toHaveBeenCalled();
  });

  it.each([
    ['throws', () => { throw new Error('stuck'); }],
    ['rejects', () => Promise.reject(new Error('stuck'))],
  ])('reports a release that %s as an unhandled error', async (_, release) => {
    const unhandled = (config.onUnhandledError = jest.fn());
    const subscription = acquire(() => 'resource', release).subscribe();

    await flush();
    subscription.unsubscribe();
    await flush();
    await flush();

    expect(unhandled.mock.calls).toEqual([[new Error('stuck')]]);
  });

  it('creates and releases a resource of its own for every subscriber', async () => {
    const release = jest.fn();
    const ids = [1, 2];
    const resource$ = acquire(() => ids.shift(), release);
    const [first, second] = [resource$.subscribe(), resource$.subscribe()];

    await flush();
    second.unsubscribe();
    expect(release.mock.calls).toEqual([[2]]);

    first.unsubscribe();
    expect(release.mock.calls).toEqual([[2], [1]]);
  });

  it('replaces the resource under switchMap, also one still being created', async () => {
    const created = { a: pending<string>(), b: pending<string>() };
    const release = jest.fn();
    const next = jest.fn();
    const names = new Subject<'a' | 'b'>();
    const subscription = names.pipe(switchMap(name => acquire(() => created[name].promise, release))).subscribe(next);

    names.next('a');
    names.next('b');
    created.b.resolve('b');
    await flush();
    created.a.resolve('a');
    await flush();

    expect(next.mock.calls).toEqual([['b']]);
    expect(release.mock.calls).toEqual([['a']]);

    subscription.unsubscribe();
    expect(release.mock.calls).toEqual([['a'], ['b']]);
  });
});
