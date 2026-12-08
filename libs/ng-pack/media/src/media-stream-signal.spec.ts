import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mediaStreamSignal } from './media-stream-signal';

/** A stream that only records its tracks */
class FakeMediaStream {
  constructor(readonly tracks: MediaStreamTrack[]) {}
}

const camera = { kind: 'video' } as MediaStreamTrack;
const otherCamera = { kind: 'video' } as MediaStreamTrack;
const microphone = { kind: 'audio' } as MediaStreamTrack;

describe('mediaStreamSignal', () => {
  beforeEach(() => {
    vi.stubGlobal('MediaStream', FakeMediaStream);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is null without tracks', () => {
    expect(mediaStreamSignal()()).toBeNull();
    expect(mediaStreamSignal(signal(null), signal(null))()).toBeNull();
  });

  it('plays the present tracks', () => {
    const stream = mediaStreamSignal(signal(camera), signal(null), signal(microphone));

    expect(stream()).toBeInstanceOf(FakeMediaStream);
    expect((stream() as unknown as FakeMediaStream).tracks).toEqual([camera, microphone]);
  });

  it('gives a new stream when a track changes, and null when it is gone', () => {
    const track = signal<MediaStreamTrack | null>(camera);
    const stream = mediaStreamSignal(track);
    const first = stream();

    track.set(otherCamera);
    expect(stream()).not.toBe(first);
    expect((stream() as unknown as FakeMediaStream).tracks).toEqual([otherCamera]);

    track.set(null);
    expect(stream()).toBeNull();
  });

  it('keeps the stream while the tracks stay the same', () => {
    const camera$ = signal<MediaStreamTrack | null>(camera);
    const microphone$ = signal<MediaStreamTrack | null>(null);
    const stream = mediaStreamSignal(camera$, microphone$);
    const first = stream();

    microphone$.set(null);
    camera$.set(camera);

    expect(stream()).toBe(first);
  });
});
