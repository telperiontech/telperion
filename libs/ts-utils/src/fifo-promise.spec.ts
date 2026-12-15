import { FifoPromise, TimeoutError } from './fifo-promise';

describe('FifoPromise', () => {
  /** A fresh class per test, so every test gets its own queue */
  function createJobs() {
    class Jobs {
      readonly log: string[] = [];

      @FifoPromise({ timeout: 1000 })
      async run(name: string, ms: number, fail = false) {
        this.log.push(`start ${name}`);
        await new Promise(resolve => setTimeout(resolve, ms));
        this.log.push(`end ${name}`);

        if (fail) throw new Error(name);

        return name;
      }
    }

    return new Jobs();
  }

  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => unhandled.push(reason);

  beforeEach(() => {
    unhandled.length = 0;
    process.on('unhandledRejection', onUnhandled);
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    process.off('unhandledRejection', onUnhandled);
  });

  it('runs calls one at a time, first in first out', async () => {
    const jobs = createJobs();
    const results = Promise.all([jobs.run('a', 20), jobs.run('b', 10)]);

    await jest.advanceTimersByTimeAsync(100);

    await expect(results).resolves.toEqual(['a', 'b']);
    expect(jobs.log).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('rejects the failed call and keeps the queue going', async () => {
    const jobs = createJobs();
    const failed = jobs.run('a', 10, true);
    const next = jobs.run('b', 10);

    failed.catch(() => undefined);
    await jest.advanceTimersByTimeAsync(100);

    await expect(failed).rejects.toThrow('a');
    await expect(next).resolves.toBe('b');
  });

  it('leaves no unhandled rejection behind a failed call', async () => {
    const jobs = createJobs();

    jobs.run('a', 10, true).catch(() => undefined);

    const next = jobs.run('b', 10);

    await jest.advanceTimersByTimeAsync(100);
    await expect(next).resolves.toBe('b');

    jest.useRealTimers();
    await new Promise(resolve => setImmediate(resolve));

    expect(unhandled).toEqual([]);
  });

  it('rejects with TimeoutError when a call runs too long', async () => {
    const jobs = createJobs();
    const slow = jobs.run('a', 5000);

    slow.catch(() => undefined);
    await jest.advanceTimersByTimeAsync(1000);

    await expect(slow).rejects.toBeInstanceOf(TimeoutError);
  });

  it('clears the timeout timer when the call resolves', async () => {
    const jobs = createJobs();
    const done = jobs.run('a', 10);

    await jest.advanceTimersByTimeAsync(10);

    await expect(done).resolves.toBe('a');
    expect(jest.getTimerCount()).toBe(0);
  });

  it('clears the timeout timer when the call rejects', async () => {
    const jobs = createJobs();
    const failed = jobs.run('a', 10, true);

    failed.catch(() => undefined);
    await jest.advanceTimersByTimeAsync(10);

    await expect(failed).rejects.toThrow('a');
    expect(jest.getTimerCount()).toBe(0);
  });
});
