import { Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { audioLevelSignal } from './audio-level-signal';

const flush = () => new Promise<void>(resolve => setTimeout(resolve));

/** One measurement the test feeds: its levels, and whether it was aborted */
interface Measurement {
  track: MediaStreamTrack;
  options: { signal?: AbortSignal; interval?: number; fftSize?: number };
  push(level: number): void;
  end(): void;
  fail(error: unknown): void;
}

const measurements: Measurement[] = [];

vi.mock('@telperion/dom-utils/media/audio', () => ({
  audioLevel: (track: MediaStreamTrack, options: Measurement['options']) => {
    const queue: IteratorResult<number, void>[] = [];
    let waiting: { resolve: (result: IteratorResult<number, void>) => void; reject: (error: unknown) => void } | undefined;
    let failure: { error: unknown } | undefined;
    const settle = (result: IteratorResult<number, void>) => (waiting ? (waiting.resolve(result), (waiting = undefined)) : queue.push(result));

    options.signal?.addEventListener('abort', () => settle({ done: true, value: undefined }), { once: true });
    measurements.push({
      track,
      options,
      push: value => settle({ done: false, value }),
      end: () => settle({ done: true, value: undefined }),
      fail: error => (waiting ? (waiting.reject(error), (waiting = undefined)) : (failure = { error })),
    });

    return {
      next: () =>
        failure
          ? Promise.reject(failure.error)
          : queue.length
            ? Promise.resolve(queue.shift()!)
            : new Promise<IteratorResult<number, void>>((resolve, reject) => (waiting = { resolve, reject })),
      return: () => Promise.resolve({ done: true, value: undefined }),
      [Symbol.asyncIterator]() {
        return this;
      },
    };
  },
}));

const track = (id: string) => ({ id }) as MediaStreamTrack;
const latest = () => measurements.at(-1)!;

describe('audioLevelSignal', () => {
  let injector: Injector;

  beforeEach(() => {
    measurements.length = 0;
    injector = TestBed.inject(Injector);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('is 0 without a track, and measures nothing', async () => {
    const level = audioLevelSignal(signal(null), { injector });

    TestBed.tick();
    await flush();

    expect(level()).toBe(0);
    expect(measurements).toHaveLength(0);
  });

  it('follows the levels of the track, with the options', async () => {
    const microphone = track('mic');
    const level = audioLevelSignal(signal(microphone), { injector, interval: 50, fftSize: 256 });

    TestBed.tick();
    await flush();
    expect(level()).toBe(0);
    expect(latest().track).toBe(microphone);
    expect(latest().options).toMatchObject({ interval: 50, fftSize: 256 });

    latest().push(0.3);
    await flush();
    expect(level()).toBe(0.3);
  });

  it('measures the new track when it changes, and stops the old one', async () => {
    const current = signal<MediaStreamTrack | null>(track('a'));
    const level = audioLevelSignal(current, { injector });

    TestBed.tick();
    await flush();
    latest().push(0.5);
    await flush();

    const first = latest();

    current.set(track('b'));
    TestBed.tick();
    await flush();

    expect(first.options.signal?.aborted).toBe(true);
    expect(latest().track.id).toBe('b');
    expect(level()).toBe(0);

    current.set(null);
    TestBed.tick();
    await flush();
    expect(latest().options.signal?.aborted).toBe(true);
  });

  it('falls back to 0 when the track ends or cannot be measured', async () => {
    const current = signal<MediaStreamTrack | null>(track('a'));
    const level = audioLevelSignal(current, { injector });

    TestBed.tick();
    await flush();
    latest().push(0.5);
    await flush();
    latest().end();
    await flush();
    expect(level()).toBe(0);

    current.set(track('b'));
    TestBed.tick();
    await flush();
    latest().push(0.4);
    await flush();
    latest().fail(new Error('no Web Audio'));
    await flush();
    expect(level()).toBe(0);
  });

  it('stops measuring when its injector is destroyed', async () => {
    audioLevelSignal(signal(track('a')), { injector });

    TestBed.tick();
    await flush();
    TestBed.resetTestingModule();

    expect(latest().options.signal?.aborted).toBe(true);
  });
});
