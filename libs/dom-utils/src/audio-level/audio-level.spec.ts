// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { audioLevel } from './audio-level';

/** An AudioContext that records what is created on it */
class FakeAudioContext {
  static instances: FakeAudioContext[] = [];

  readonly resume = vi.fn(() => Promise.resolve());
  readonly close = vi.fn(() => Promise.resolve());
  readonly sources: FakeSource[] = [];

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createMediaStreamSource(stream: FakeMediaStream): FakeSource {
    const source = new FakeSource(stream);

    this.sources.push(source);

    return source;
  }
}

class FakeSource {
  readonly connect = vi.fn();
  readonly disconnect = vi.fn();

  constructor(readonly stream: FakeMediaStream) {}
}

/** An analyser whose samples the test sets */
class FakeAnalyserNode {
  static samples: number[] = [];
  static instances: FakeAnalyserNode[] = [];

  readonly fftSize: number;

  constructor(readonly context: FakeAudioContext, { fftSize }: AnalyserOptions) {
    this.fftSize = fftSize ?? 2048;
    FakeAnalyserNode.instances.push(this);
  }

  getFloatTimeDomainData(samples: Float32Array): void {
    samples.set(FakeAnalyserNode.samples.slice(0, samples.length));
  }
}

class FakeMediaStream {
  constructor(readonly tracks: MediaStreamTrack[]) {}
}

const track = () => new EventTarget() as MediaStreamTrack;
const context = () => FakeAudioContext.instances.at(-1)!;

describe('audioLevel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeAudioContext.instances = [];
    FakeAnalyserNode.instances = [];
    FakeAnalyserNode.samples = [];
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('AnalyserNode', FakeAnalyserNode);
    vi.stubGlobal('MediaStream', FakeMediaStream);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('yields the RMS of the samples every interval', async () => {
    const microphone = track();
    const levels = audioLevel(microphone, { interval: 50, fftSize: 4 });
    const first = levels.next();

    FakeAnalyserNode.samples = [0.5, -0.5, 0.5, -0.5];
    await vi.advanceTimersByTimeAsync(50);
    expect((await first).value).toBe(0.5);

    const second = levels.next();

    FakeAnalyserNode.samples = [0, 0, 0, 0];
    await vi.advanceTimersByTimeAsync(50);
    expect((await second).value).toBe(0);

    expect(context().sources[0]!.stream.tracks).toEqual([microphone]);
    expect(context().sources[0]!.connect).toHaveBeenCalledWith(FakeAnalyserNode.instances[0]);
    expect(FakeAnalyserNode.instances[0]!.fftSize).toBe(4);
    await levels.return();
  });

  it('reads every 100 ms with 512 samples by default', async () => {
    const levels = audioLevel(track());
    const first = levels.next();

    FakeAnalyserNode.samples = new Array(512).fill(1);
    await vi.advanceTimersByTimeAsync(99);
    expect(FakeAnalyserNode.instances[0]!.fftSize).toBe(512);

    await vi.advanceTimersByTimeAsync(1);
    expect((await first).value).toBe(1);
    await levels.return();
  });

  it('keeps only the latest level while the loop is busy', async () => {
    const levels = audioLevel(track(), { interval: 10, fftSize: 1 });
    const first = levels.next();

    FakeAnalyserNode.samples = [0.1];
    await vi.advanceTimersByTimeAsync(10);
    await first;
    FakeAnalyserNode.samples = [0.2];
    await vi.advanceTimersByTimeAsync(10);
    FakeAnalyserNode.samples = [0.3];
    await vi.advanceTimersByTimeAsync(10);

    expect((await levels.next()).value).toBeCloseTo(0.3);
    await levels.return();
  });

  it('shares one resumed context, and closes it when the last measurement ends', async () => {
    const first = audioLevel(track());
    const second = audioLevel(track());
    const pending = [first.next(), second.next()];

    await vi.advanceTimersByTimeAsync(100);
    await Promise.all(pending);

    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(context().resume).toHaveBeenCalledTimes(1);
    expect(context().sources).toHaveLength(2);

    await first.return();
    expect(context().sources[0]!.disconnect).toHaveBeenCalled();
    expect(context().close).not.toHaveBeenCalled();

    await second.return();
    expect(context().sources[1]!.disconnect).toHaveBeenCalled();
    expect(context().close).toHaveBeenCalledTimes(1);
  });

  it('opens a new context after the last one closed', async () => {
    const first = audioLevel(track());
    const pending = first.next();

    await first.return();
    await pending;

    const second = audioLevel(track());
    const next = second.next();

    expect(FakeAudioContext.instances).toHaveLength(2);
    expect(FakeAudioContext.instances[0]!.close).toHaveBeenCalled();
    await second.return();
    await next;
  });

  it('ends when the signal aborts, and stops reading', async () => {
    const controller = new AbortController();
    const levels = audioLevel(track(), { signal: controller.signal });
    const pending = levels.next();

    await vi.advanceTimersByTimeAsync(0);
    controller.abort();

    await expect(pending).resolves.toEqual({ done: true, value: undefined });
    expect(context().sources[0]!.disconnect).toHaveBeenCalled();
    expect(context().close).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends when the track ends', async () => {
    const microphone = track();
    const levels = audioLevel(microphone);
    const pending = levels.next();

    await vi.advanceTimersByTimeAsync(0);
    microphone.dispatchEvent(new Event('ended'));

    await expect(pending).resolves.toEqual({ done: true, value: undefined });
    expect(context().sources[0]!.disconnect).toHaveBeenCalled();
    expect(context().close).toHaveBeenCalled();
  });

  it('opens nothing when it ends before the first next()', async () => {
    const levels = audioLevel(track());

    await levels.return();

    expect(FakeAudioContext.instances).toHaveLength(0);
  });
});
