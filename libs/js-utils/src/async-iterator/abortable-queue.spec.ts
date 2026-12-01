import { AbortableQueue } from './abortable-queue';

describe('AbortableQueue', () => {
  it('hands pushed values to the loop in order, also to a waiting next()', async () => {
    const controller = new AbortController();
    const queue = new AbortableQueue<number>({ signal: controller.signal });
    const iterator = queue[Symbol.asyncIterator]();

    queue.push(1);
    queue.push(2);

    expect((await iterator.next()).value).toBe(1);
    expect((await iterator.next()).value).toBe(2);

    const waiting = iterator.next();

    queue.push(3);
    expect((await waiting).value).toBe(3);
    controller.abort();
  });

  it('keeps only the latest value with latestOnly', async () => {
    const controller = new AbortController();
    const queue = new AbortableQueue<number>({ signal: controller.signal, latestOnly: true });
    const iterator = queue[Symbol.asyncIterator]();

    [1, 2, 3].forEach(queue.push);

    expect((await iterator.next()).value).toBe(3);
    controller.abort();
  });

  it('ends a waiting next() when the signal aborts, and drops later values', async () => {
    const controller = new AbortController();
    const queue = new AbortableQueue<number>({ signal: controller.signal });
    const iterator = queue[Symbol.asyncIterator]();
    const waiting = iterator.next();

    controller.abort();
    queue.push(1);

    await expect(waiting).resolves.toEqual({ done: true, value: undefined });
    await expect(iterator.next()).resolves.toEqual({ done: true, value: undefined });
  });

  it('ends at once with an aborted signal', async () => {
    const queue = new AbortableQueue<number>({ signal: AbortSignal.abort() });

    queue.push(1);

    await expect(queue[Symbol.asyncIterator]().next()).resolves.toEqual({ done: true, value: undefined });
  });

  it('works with for await', async () => {
    const controller = new AbortController();
    const queue = new AbortableQueue<number>({ signal: controller.signal });
    const seen: number[] = [];

    setTimeout(() => [1, 2, 3].forEach(queue.push));

    for await (const value of queue) {
      seen.push(value);

      if (value === 3) controller.abort();
    }

    expect(seen).toEqual([1, 2, 3]);
  });
});
