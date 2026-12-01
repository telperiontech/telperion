// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { userMediaTrack } from './user-media-track';

const flush = () => new Promise<void>(resolve => setTimeout(resolve));

/** A track the test can end, which records whether it was stopped */
class FakeTrack extends EventTarget {
  readonly stop = vi.fn();

  end(): void {
    this.dispatchEvent(new Event('ended'));
  }
}

describe('userMediaTrack', () => {
  let track: FakeTrack;
  let getUserMedia: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    track = new FakeTrack();
    getUserMedia = vi.fn(() => Promise.resolve({ getTracks: () => [track] }));
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens the track with the constraints and yields it', async () => {
    const tracks = userMediaTrack({ video: { deviceId: { exact: 'cam' } } });

    expect((await tracks.next()).value).toBe(track);
    expect(getUserMedia).toHaveBeenCalledWith({ video: { deviceId: { exact: 'cam' } } });
    await tracks.return();
  });

  it('ends when the track ends, and stops it', async () => {
    const tracks = userMediaTrack({ audio: true });

    await tracks.next();

    const pending = tracks.next();

    track.end();

    await expect(pending).resolves.toEqual({ done: true, value: undefined });
    expect(track.stop).toHaveBeenCalled();
  });

  it('stops the track on break', async () => {
    for await (const _ of userMediaTrack({ audio: true })) {
      break;
    }

    expect(track.stop).toHaveBeenCalled();
  });

  it('stops the track at once when the signal aborts, even while the loop is busy', async () => {
    const controller = new AbortController();
    const tracks = userMediaTrack({ audio: true }, { signal: controller.signal });

    await tracks.next();
    controller.abort();

    expect(track.stop).toHaveBeenCalled();
    await expect(tracks.next()).resolves.toEqual({ done: true, value: undefined });
  });

  it('ends at once when the signal aborts during the permission prompt, and stops the late track', async () => {
    const controller = new AbortController();
    const prompt = Promise.withResolvers<{ getTracks: () => FakeTrack[] }>();

    getUserMedia.mockReturnValueOnce(prompt.promise);

    const pending = userMediaTrack({ video: true }, { signal: controller.signal }).next();

    await flush();
    controller.abort();
    await expect(pending).resolves.toEqual({ done: true, value: undefined });

    prompt.resolve({ getTracks: () => [track] });
    await flush();
    expect(track.stop).toHaveBeenCalled();
  });

  it('throws the permission error on the first next()', async () => {
    const denied = new DOMException('Permission denied', 'NotAllowedError');

    getUserMedia.mockReturnValueOnce(Promise.reject(denied));

    await expect(userMediaTrack({ video: true }).next()).rejects.toBe(denied);
  });
});
