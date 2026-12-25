import { firstValueFrom } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { WebLock } from './web-lock';

/** `WebLock` on the browser's own locks: the other specs run on `FakeLocks` */
describe('WebLock in a browser', () => {
  const nameOf = () => `spec/${crypto.randomUUID()}`;

  it('is held until unsubscribe, then passes on', async () => {
    const lock = new WebLock(nameOf());
    const [second, free] = [vi.fn(), vi.fn()];
    const holding = lock.hold().subscribe();
    const waiting = lock.hold().subscribe(second);

    lock.free().subscribe(free);
    await vi.waitFor(async () => expect(await firstValueFrom(lock.held())).toBe(true));
    expect(second).not.toHaveBeenCalled();

    holding.unsubscribe();
    await vi.waitFor(() => expect(second).toHaveBeenCalledTimes(1));
    expect(free).not.toHaveBeenCalled();

    waiting.unsubscribe();
    await vi.waitFor(() => expect(free).toHaveBeenCalledTimes(1));
    await vi.waitFor(async () => expect(await firstValueFrom(lock.held())).toBe(false));
  });

  it('leaves the queue on unsubscribe, without an error', async () => {
    const lock = new WebLock(nameOf());
    const dropped = vi.fn();
    const holding = lock.hold().subscribe();

    lock.hold().subscribe({ next: dropped, error: dropped }).unsubscribe();
    holding.unsubscribe();
    await firstValueFrom(lock.free());

    expect(dropped).not.toHaveBeenCalled();
  });

  it('passes on when the frame that holds it goes away', async () => {
    const name = nameOf();
    const frame = document.body.appendChild(document.createElement('iframe'));
    const taken = vi.fn();

    await firstValueFrom(new WebLock(name, { locks: frame.contentWindow!.navigator.locks }).free());
    new WebLock(name, { locks: frame.contentWindow!.navigator.locks }).hold().subscribe();
    await vi.waitFor(async () => expect(await firstValueFrom(new WebLock(name).held())).toBe(true));

    const next = new WebLock(name).hold().subscribe(taken);

    frame.remove();
    await vi.waitFor(() => expect(taken).toHaveBeenCalledTimes(1));
    next.unsubscribe();
  });

  it('errors when the lock is stolen', async () => {
    const name = nameOf();
    const [taken, error] = [vi.fn(), vi.fn()];

    new WebLock(name).hold().subscribe({ next: taken, error });
    await vi.waitFor(() => expect(taken).toHaveBeenCalledTimes(1));
    await navigator.locks.request(name, { steal: true }, () => undefined);

    await vi.waitFor(() => expect(error).toHaveBeenCalledWith(expect.objectContaining({ name: 'AbortError' })));
  });
});
