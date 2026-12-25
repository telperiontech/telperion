import { describe, expect, it, vi } from 'vitest';

import { FakeLocks } from './fake-locks';

const settled = () => new Promise<void>(resolve => setTimeout(resolve));
/** A callback that holds its lock for good */
const forever = () => new Promise<never>(() => undefined);

describe('FakeLocks', () => {
  it('settles a request as its callback does, and frees the lock', async () => {
    const locks = new FakeLocks().context();
    const error = new Error('boom');

    await expect(locks.request('lock', async lock => lock?.name)).resolves.toBe('lock');
    await expect(locks.request('lock', () => Promise.reject(error))).rejects.toBe(error);
    await expect(locks.request('lock', () => { throw error; })).rejects.toBe(error);
    await expect(locks.request('lock', { mode: 'shared' }, async lock => lock?.mode)).resolves.toBe('shared');
  });

  it('grants asynchronously', async () => {
    const callback = vi.fn();
    const request = new FakeLocks().context().request('lock', callback);

    expect(callback).not.toHaveBeenCalled();
    await request;
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('shares a lock between shared requests, but not past a waiting exclusive one', async () => {
    const locks = new FakeLocks().context();

    void locks.request('lock', { mode: 'shared' }, forever);
    void locks.request('lock', { mode: 'shared' }, forever);
    void locks.request('lock', forever);
    void locks.request('lock', { mode: 'shared' }, forever);
    await settled();

    expect(await locks.query()).toEqual({
      held: [{ name: 'lock', mode: 'shared' }, { name: 'lock', mode: 'shared' }],
      pending: [{ name: 'lock', mode: 'exclusive' }, { name: 'lock', mode: 'shared' }],
    });
  });

  it('rejects an aborted request while it waits, and ignores the signal once the lock is granted', async () => {
    const locks = new FakeLocks().context();
    const [held, waiting] = [new AbortController(), new AbortController()];
    const rejected = vi.fn();

    locks.request('lock', { signal: held.signal }, forever).catch(rejected);
    await settled();

    const request = locks.request('lock', { signal: waiting.signal }, forever);

    waiting.abort();
    held.abort();
    await expect(request).rejects.toBe(waiting.signal.reason);
    await expect(locks.request('lock', { signal: AbortSignal.abort('late') }, forever)).rejects.toBe('late');
    expect(rejected).not.toHaveBeenCalled();
    expect(await locks.query()).toEqual({ held: [{ name: 'lock', mode: 'exclusive' }], pending: [] });
  });

  it('frees the locks of a dead context and never answers it again', async () => {
    const locks = new FakeLocks();
    const [dead, alive] = [locks.context(), locks.context()];
    const [waiting, late, next] = [vi.fn(), vi.fn(), vi.fn()];

    void dead.request('lock', forever);
    void dead.request('lock', waiting);
    void alive.request('lock', next);
    await settled();
    expect(next).not.toHaveBeenCalled();

    dead.die();
    void dead.request('other', late);
    await settled();

    expect(next).toHaveBeenCalledTimes(1);
    expect(waiting).not.toHaveBeenCalled();
    expect(late).not.toHaveBeenCalled();
  });

  it.each([{ ifAvailable: true }, { steal: true }])('rejects the unsupported option %o', async options => {
    await expect(new FakeLocks().context().request('lock', options, forever)).rejects.toThrow('neither');
  });
});
