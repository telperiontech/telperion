import { OpenPromise } from '@telperion/js-utils/open-promise';

import { concurrencyLimit } from './concurrency-limit';

const flush = () => new Promise(resolve => setTimeout(resolve));

describe('concurrencyLimit', () => {
  it('should run at most `concurrency` tasks at a time', async () => {
    const limit = concurrencyLimit(2);
    const gates = [new OpenPromise<string>(), new OpenPromise<string>(), new OpenPromise<string>()];
    const started: number[] = [];
    const results = gates.map((gate, index) =>
      limit(() => {
        started.push(index);

        return gate;
      }),
    );

    await flush();
    expect(started).toEqual([0, 1]);
    expect(limit.active).toBe(2);
    expect(limit.pending).toBe(1);

    gates[0].resolve('a');
    await flush();
    expect(started).toEqual([0, 1, 2]);
    expect(limit.active).toBe(2);
    expect(limit.pending).toBe(0);

    gates[1].resolve('b');
    gates[2].resolve('c');
    await expect(Promise.all(results)).resolves.toEqual(['a', 'b', 'c']);
    expect(limit.active).toBe(0);
  });

  it('should count a task as active right after the call', () => {
    const limit = concurrencyLimit(1);

    limit(() => new OpenPromise());
    limit(() => new OpenPromise());

    expect(limit.active).toBe(1);
    expect(limit.pending).toBe(1);
  });

  it('should start queued tasks in the order they were given', async () => {
    const limit = concurrencyLimit(1);
    const order: number[] = [];

    await Promise.all([1, 2, 3, 4].map(n => limit(() => order.push(n))));

    expect(order).toEqual([1, 2, 3, 4]);
  });

  it('should free the slot of a rejected task and pass the rejection on', async () => {
    const limit = concurrencyLimit(1);
    const failed = limit(() => Promise.reject(new Error('nope')));
    const next = limit(() => 'next');

    await expect(failed).rejects.toThrow('nope');
    await expect(next).resolves.toBe('next');
    expect(limit.active).toBe(0);
  });

  it('should reject instead of throwing when a task throws synchronously', async () => {
    const limit = concurrencyLimit(1);
    const result = limit(() => {
      throw new Error('sync');
    });

    await expect(result).rejects.toThrow('sync');
  });

  it('should count values below 1 and NaN as 1', async () => {
    for (const concurrency of [0, -3, 0.5, NaN]) {
      const limit = concurrencyLimit(concurrency);

      limit(() => new OpenPromise());
      limit(() => new OpenPromise());

      expect(limit.active).toBe(1);
      expect(limit.pending).toBe(1);
    }
  });

  it('should run everything at once with Infinity', () => {
    const limit = concurrencyLimit(Infinity);

    Array.from({ length: 50 }, () => limit(() => new OpenPromise()));

    expect(limit.active).toBe(50);
    expect(limit.pending).toBe(0);
  });
});
