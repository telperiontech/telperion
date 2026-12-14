// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { displayMediaSupported, displayMediaTracks } from './display-media-tracks';

const flush = () => new Promise<void>(resolve => setTimeout(resolve));

/** A track the test can end, which records whether it was stopped */
class FakeTrack extends EventTarget {
  readonly stop = vi.fn();

  end(): void {
    this.dispatchEvent(new Event('ended'));
  }
}

/** A captured screen: a video track and, when shared with sound, an audio track */
class FakeCapture {
  readonly video = new FakeTrack();

  constructor(readonly audio: FakeTrack | null = null) {}

  readonly getVideoTracks = () => [this.video];
  readonly getAudioTracks = () => [this.audio].filter(track => track !== null);
  readonly getTracks = () => [...this.getVideoTracks(), ...this.getAudioTracks()];
}

describe('displayMediaTracks', () => {
  let capture: FakeCapture;
  let getDisplayMedia: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    capture = new FakeCapture(new FakeTrack());
    getDisplayMedia = vi.fn(() => Promise.resolve(capture));
    vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens the picker at the call, inside the user gesture', async () => {
    const tracks = displayMediaTracks({ video: true, audio: true });

    expect(getDisplayMedia).toHaveBeenCalledWith({ video: true, audio: true });
    await tracks.return();
  });

  it('yields the video and the audio track of the capture', async () => {
    const tracks = displayMediaTracks({ audio: true });

    expect((await tracks.next()).value).toEqual({ video: capture.video, audio: capture.audio });
    await tracks.return();
  });

  it('yields no audio track when the capture has none', async () => {
    capture = new FakeCapture();

    const tracks = displayMediaTracks();

    expect(getDisplayMedia).toHaveBeenCalledWith({});
    expect((await tracks.next()).value).toEqual({ video: capture.video, audio: null });
    await tracks.return();
  });

  it('ends when the video track ends, and stops the audio track too', async () => {
    const tracks = displayMediaTracks({ audio: true });

    await tracks.next();

    const pending = tracks.next();

    capture.video.end();

    await expect(pending).resolves.toEqual({ done: true, value: undefined });
    await flush();
    expect(capture.audio!.stop).toHaveBeenCalled();
    expect(capture.video.stop).toHaveBeenCalled();
  });

  it('goes on without the audio track when only that ends', async () => {
    const tracks = displayMediaTracks({ audio: true });

    await tracks.next();

    const pending = tracks.next();

    capture.audio!.end();

    await expect(pending).resolves.toEqual({ done: false, value: { video: capture.video, audio: null } });
    expect(capture.video.stop).not.toHaveBeenCalled();

    const last = tracks.next();

    capture.video.end();
    await expect(last).resolves.toEqual({ done: true, value: undefined });
  });

  it('stops every track on break', async () => {
    for await (const _ of displayMediaTracks({ audio: true })) {
      break;
    }

    await flush();
    expect(capture.video.stop).toHaveBeenCalled();
    expect(capture.audio!.stop).toHaveBeenCalled();
  });

  it('stops every track when the signal aborts, even while the loop is busy', async () => {
    const controller = new AbortController();
    const tracks = displayMediaTracks({ audio: true }, { signal: controller.signal });

    await tracks.next();
    controller.abort();
    await flush();

    expect(capture.video.stop).toHaveBeenCalled();
    expect(capture.audio!.stop).toHaveBeenCalled();
    await expect(tracks.next()).resolves.toEqual({ done: true, value: undefined });
  });

  it('ends at once when the signal aborts while the picker is open, and stops the late capture', async () => {
    const controller = new AbortController();
    const picker = Promise.withResolvers<FakeCapture>();

    getDisplayMedia.mockReturnValueOnce(picker.promise);

    const pending = displayMediaTracks({ audio: true }, { signal: controller.signal }).next();

    await flush();
    controller.abort();
    await expect(pending).resolves.toEqual({ done: true, value: undefined });

    picker.resolve(capture);
    await flush();
    expect(capture.video.stop).toHaveBeenCalled();
    expect(capture.audio!.stop).toHaveBeenCalled();
  });

  it('stops a capture nobody iterated, e.g. after return() before the first next()', async () => {
    await displayMediaTracks().return();
    await flush();

    expect(capture.video.stop).toHaveBeenCalled();
  });

  it('throws the error of a dismissed picker on the first next()', async () => {
    const dismissed = new DOMException('Permission denied', 'NotAllowedError');

    getDisplayMedia.mockReturnValueOnce(Promise.reject(dismissed));

    await expect(displayMediaTracks().next()).rejects.toBe(dismissed);
  });

  it('throws on the first next() where the browser has no screen capture', async () => {
    vi.stubGlobal('navigator', { mediaDevices: {} });

    await expect(displayMediaTracks().next()).rejects.toBeInstanceOf(TypeError);
  });
});

describe('displayMediaSupported', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is true where the browser has getDisplayMedia', () => {
    vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: vi.fn() } });

    expect(displayMediaSupported()).toBe(true);
  });

  it('is false where it has none, or no media devices at all', () => {
    vi.stubGlobal('navigator', { mediaDevices: {} });
    expect(displayMediaSupported()).toBe(false);

    vi.stubGlobal('navigator', {});
    expect(displayMediaSupported()).toBe(false);
  });
});
