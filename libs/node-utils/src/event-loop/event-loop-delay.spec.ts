import * as perfHooks from 'node:perf_hooks';

import { firstValueFrom, take, toArray } from 'rxjs';

import { eventLoopDelay } from './event-loop-delay';

jest.mock('node:perf_hooks', () => {
  const actual = jest.requireActual<typeof perfHooks>('node:perf_hooks');

  return { ...actual, monitorEventLoopDelay: jest.fn(actual.monitorEventLoopDelay) };
});

describe('eventLoopDelay', () => {
  const monitor = jest.mocked(perfHooks.monitorEventLoopDelay);
  const block = (ms: number) => {
    const until = Date.now() + ms;

    while (Date.now() < until) {
      // keep the loop busy
    }
  };

  beforeEach(() => monitor.mockClear());

  it('emits once per window, each covering only its own window', async () => {
    const started = Date.now();
    const windows = await firstValueFrom(eventLoopDelay({ window: 50, resolution: 1 }).pipe(take(3), toArray()));

    expect(windows).toHaveLength(3);
    expect(Date.now() - started).toBeGreaterThanOrEqual(140);
    windows.forEach((delay) => {
      expect(Object.keys(delay).sort()).toEqual(['max', 'mean', 'p50', 'p99']);
      expect(delay.max).toBeGreaterThanOrEqual(delay.p99);
      expect(delay.p99).toBeGreaterThanOrEqual(delay.p50);
      expect(delay.p50).toBeGreaterThanOrEqual(0);
    });
  });

  it('shows a blocked loop, and the next window no longer does', async () => {
    setTimeout(() => block(150), 20);

    const [blocked, next] = await firstValueFrom(eventLoopDelay({ window: 250, resolution: 5 }).pipe(take(2), toArray()));

    expect(blocked.max).toBeGreaterThan(0.1);
    expect(blocked.max).toBeLessThan(1);
    expect(next.max).toBeLessThan(0.1);
  });

  it('reads an idle loop as about 0', async () => {
    const delay = await firstValueFrom(eventLoopDelay({ window: 100 }));

    // without the subtraction p50 would be at least the 10 ms resolution; timer granularity (about 15 ms on Windows) adds a little
    expect(delay.p50).toBeLessThan(0.02);
  });

  it('reports the requested percentiles', async () => {
    const delay = await firstValueFrom(eventLoopDelay({ window: 30, percentiles: [90, 99.9] }));

    expect(Object.keys(delay).sort()).toEqual(['max', 'mean', 'p90', 'p99.9']);
    expect(delay['p99.9']).toBeGreaterThanOrEqual(delay.p90);
  });

  it('enables a histogram per subscription and disables it on unsubscribe', () => {
    const subscription = eventLoopDelay({ window: 1_000 }).subscribe();
    const histogram = monitor.mock.results[0].value as perfHooks.IntervalHistogram;
    const disable = jest.spyOn(histogram, 'disable');

    expect(monitor).toHaveBeenCalledWith({ resolution: 10 });
    expect(histogram.enable()).toBe(false); // already enabled
    subscription.unsubscribe();
    expect(disable).toHaveBeenCalledTimes(1);
    expect(histogram.enable()).toBe(true); // was disabled
    histogram.disable();
  });

  it('does nothing until subscribed', () => {
    eventLoopDelay();
    expect(monitor).not.toHaveBeenCalled();
  });
});
