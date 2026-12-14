import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DISPLAY_MEDIA_CAPTURE, type DisplayMediaCapture, displayMediaTracksSignal } from './display-media-tracks-signal';
import { mediaStreamSignal } from './media-stream-signal';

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

/** A stream that only records its tracks: the test DOM has no `MediaStream` */
class FakeMediaStream {
  constructor(readonly tracks: MediaStreamTrack[]) {}
}

describe('displayMediaTracksSignal', () => {
  let captures: FakeCapture[];
  let getDisplayMedia: ReturnType<typeof vi.fn>;
  let requests: Subject<DisplayMediaStreamOptions | null>;

  /** Each request picks the next capture of `captures` */
  function setup(...picked: FakeCapture[]) {
    captures = picked;

    return displayMediaTracksSignal(requests, { injector: TestBed.inject(Injector) });
  }

  beforeEach(() => {
    requests = new Subject();
    getDisplayMedia = vi.fn(() => Promise.resolve(captures[getDisplayMedia.mock.calls.length - 1]));
    vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } });
    vi.stubGlobal('MediaStream', FakeMediaStream);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shares nothing until asked, then opens the picker within the request', async () => {
    const screen = setup(new FakeCapture());

    await flush();
    expect(screen()).toBeNull();
    expect(getDisplayMedia).not.toHaveBeenCalled();

    requests.next({ video: true });

    // Within the click: browsers open the picker only from a user gesture
    expect(getDisplayMedia).toHaveBeenCalledWith({ video: true });
    expect(screen()).toBeNull();
    await flush();

    expect(screen.video()).toBe(captures[0]!.video);
    expect(screen.audio()).toBeNull();
    expect(screen.error()).toBeUndefined();
  });

  it('gives the audio track when the capture has one, apart from the video track', async () => {
    const screen = setup(new FakeCapture(new FakeTrack()));
    const preview = mediaStreamSignal(screen.video);

    requests.next({ audio: true });
    await flush();

    expect(screen()).toEqual({ video: captures[0]!.video, audio: captures[0]!.audio });
    expect(screen.audio()).toBe(captures[0]!.audio);
    expect(preview()).toEqual(new FakeMediaStream([captures[0]!.video as unknown as MediaStreamTrack]));
  });

  it('keeps the video when only the audio track ends', async () => {
    const screen = setup(new FakeCapture(new FakeTrack()));

    requests.next({ audio: true });
    await flush();
    captures[0]!.audio!.end();
    await flush();

    expect(screen.video()).toBe(captures[0]!.video);
    expect(screen.audio()).toBeNull();
  });

  it('stops the capture when asked to stop', async () => {
    const screen = setup(new FakeCapture(new FakeTrack()));

    requests.next({ audio: true });
    await flush();
    requests.next(null);

    expect(screen()).toBeNull();
    expect(screen.video()).toBeNull();
    expect(screen.audio()).toBeNull();
    await flush();
    expect(captures[0]!.video.stop).toHaveBeenCalled();
    expect(captures[0]!.audio!.stop).toHaveBeenCalled();
  });

  it('is over the same way when the browser\'s own "Stop sharing" ends the video track', async () => {
    const screen = setup(new FakeCapture(new FakeTrack()));

    requests.next({ audio: true });
    await flush();
    captures[0]!.video.end();
    await flush();

    expect(screen()).toBeNull();
    expect(screen.error()).toBeUndefined();
    expect(captures[0]!.audio!.stop).toHaveBeenCalled();
  });

  it('shares again after the last share ended', async () => {
    const screen = setup(new FakeCapture(), new FakeCapture());

    requests.next({});
    await flush();
    captures[0]!.video.end();
    await flush();
    requests.next({});
    await flush();

    expect(screen.video()).toBe(captures[1]!.video);
  });

  it('replaces the capture before it on a new request', async () => {
    const screen = setup(new FakeCapture(), new FakeCapture());

    requests.next({});
    await flush();
    requests.next({});
    await flush();

    expect(captures[0]!.video.stop).toHaveBeenCalled();
    expect(captures[1]!.video.stop).not.toHaveBeenCalled();
    expect(screen.video()).toBe(captures[1]!.video);
  });

  it('shares nothing and reports why when the user dismisses the picker, until the next request', async () => {
    const dismissed = new DOMException('Permission denied', 'NotAllowedError');
    const screen = setup(new FakeCapture(), new FakeCapture());

    getDisplayMedia.mockReturnValueOnce(Promise.reject(dismissed));
    requests.next({});
    await flush();

    expect(screen()).toBeNull();
    expect(screen.error()).toBe(dismissed);

    requests.next({});
    expect(screen.error()).toBeUndefined();
    await flush();
    expect(screen.video()).toBe(captures[1]!.video);
  });

  it('stops a capture the picker hands over after a request to stop', async () => {
    const picker = Promise.withResolvers<FakeCapture>();
    const capture = new FakeCapture(new FakeTrack());
    const screen = setup();

    getDisplayMedia.mockReturnValueOnce(picker.promise);
    requests.next({ audio: true });
    requests.next(null);
    picker.resolve(capture);
    await flush();

    expect(screen()).toBeNull();
    expect(capture.video.stop).toHaveBeenCalled();
    expect(capture.audio!.stop).toHaveBeenCalled();
  });

  it('stops the capture when its injector is destroyed', async () => {
    setup(new FakeCapture(new FakeTrack()));

    requests.next({ audio: true });
    await flush();
    TestBed.resetTestingModule();
    await flush();

    expect(captures[0]!.video.stop).toHaveBeenCalled();
    expect(captures[0]!.audio!.stop).toHaveBeenCalled();
  });

  it('reports an error where the browser has no screen capture', async () => {
    vi.stubGlobal('navigator', { mediaDevices: {} });

    const screen = setup();

    requests.next({});
    await flush();

    expect(screen()).toBeNull();
    expect(screen.error()).toBeInstanceOf(TypeError);
  });

  it('captures with the provided DISPLAY_MEDIA_CAPTURE', async () => {
    const video = new FakeTrack() as unknown as MediaStreamTrack;
    const capture = vi.fn<DisplayMediaCapture>(async function* () {
      yield { video, audio: null };
    });

    TestBed.configureTestingModule({ providers: [{ provide: DISPLAY_MEDIA_CAPTURE, useValue: capture }] });

    const screen = setup();

    requests.next({ audio: true });
    expect(capture).toHaveBeenCalledWith({ audio: true }, { signal: expect.any(AbortSignal) });
    await flush();

    // The capture ended by itself right after its tracks
    expect(getDisplayMedia).not.toHaveBeenCalled();
    expect(screen()).toBeNull();
  });
});
