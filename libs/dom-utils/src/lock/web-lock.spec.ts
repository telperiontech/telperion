import { firstValueFrom, lastValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WebLocksUnavailableError } from './errors';
import { FakeLocks } from './testing';
import { WebLock } from './web-lock';

const settled = () => new Promise<void>(resolve => setTimeout(resolve));

describe('WebLock', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('requests nothing before it is subscribed', async () => {
    const locks = new FakeLocks();
    const lock = new WebLock('lock', { locks: locks.context() });

    lock.hold();
    lock.free();
    await settled();

    expect(await firstValueFrom(lock.held())).toBe(false);
  });

  it('is held by one context at a time, and passes on when it is let go or its context dies', async () => {
    const locks = new FakeLocks();
    const [a, b, c] = [locks.context(), locks.context(), locks.context()];
    const holders: string[] = [];
    const first = new WebLock('lock', { locks: a }).hold().subscribe(() => holders.push('a'));

    new WebLock('lock', { locks: b }).hold().subscribe(() => holders.push('b'));
    new WebLock('lock', { locks: c }).hold().subscribe(() => holders.push('c'));

    await settled();
    expect(holders).toEqual(['a']);

    first.unsubscribe();
    await settled();
    expect(holders).toEqual(['a', 'b']);

    b.die();
    await settled();
    expect(holders).toEqual(['a', 'b', 'c']);
  });

  it('keeps locks of other names apart', async () => {
    const locks = new FakeLocks().context();
    const other = vi.fn();

    new WebLock('lock', { locks }).hold().subscribe();
    new WebLock('other', { locks }).hold().subscribe(other);
    await settled();

    expect(other).toHaveBeenCalledTimes(1);
  });

  it('leaves the queue on unsubscribe', async () => {
    const locks = new FakeLocks().context();
    const lock = new WebLock('lock', { locks });
    const dropped = vi.fn();
    const holder = lock.hold().subscribe();
    const waiting = lock.hold().subscribe({ next: dropped, error: dropped });

    await settled();
    waiting.unsubscribe();
    holder.unsubscribe();
    await settled();

    expect(dropped).not.toHaveBeenCalled();
    expect(await locks.query()).toEqual({ held: [], pending: [] });
  });

  it('says once that nobody holds it, and does not keep it', async () => {
    const lock = new WebLock('lock', { locks: new FakeLocks().context() });
    const observer = { next: vi.fn(), complete: vi.fn() };
    const holder = lock.hold().subscribe();

    lock.free().subscribe(observer);
    await settled();
    expect(await firstValueFrom(lock.held())).toBe(true);
    expect(observer.next).not.toHaveBeenCalled();

    holder.unsubscribe();
    await settled();
    expect(observer.next).toHaveBeenCalledTimes(1);
    expect(observer.complete).toHaveBeenCalledTimes(1);
    expect(await firstValueFrom(lock.held())).toBe(false);
  });

  it('says it is free only after those who waited before', async () => {
    const lock = new WebLock('lock', { locks: new FakeLocks().context() });
    const free = vi.fn();
    const first = lock.hold().subscribe();
    const second = lock.hold().subscribe();

    lock.free().subscribe(free);
    first.unsubscribe();
    await settled();
    expect(free).not.toHaveBeenCalled();

    second.unsubscribe();
    await settled();
    expect(free).toHaveBeenCalledTimes(1);
  });

  it.each(['hold', 'free', 'held'] as const)('errors in %s() where there are no Web Locks', async method => {
    vi.stubGlobal('navigator', {});
    await expect(lastValueFrom<unknown>(new WebLock('lock')[method]())).rejects.toThrow(WebLocksUnavailableError);

    vi.stubGlobal('navigator', undefined);
    await expect(lastValueFrom<unknown>(new WebLock('lock')[method]())).rejects.toThrow(WebLocksUnavailableError);
  });

  it('passes on an error of the browser', async () => {
    const error = new DOMException('sandboxed', 'SecurityError');
    const locks = { request: () => Promise.reject(error), query: () => Promise.reject(error) };
    const lock = new WebLock('lock', { locks });

    await expect(firstValueFrom(lock.hold())).rejects.toBe(error);
    await expect(firstValueFrom(lock.held())).rejects.toBe(error);
  });

  it('uses navigator.locks by default', async () => {
    vi.stubGlobal('navigator', { locks: new FakeLocks().context() });

    await expect(firstValueFrom(new WebLock('lock').hold())).resolves.toBeUndefined();
  });
});
