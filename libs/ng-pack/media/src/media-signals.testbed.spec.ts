import { Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { UserMediaTrackConstraints } from '@telperion/dom-utils/media/user-media-track';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mediaDevicesSignal } from './media-devices-signal';
import { userMediaTrackSignal } from './user-media-track-signal';

const flush = () => new Promise<void>(resolve => setTimeout(resolve));
const camera = { deviceId: 'cam', kind: 'videoinput' } as MediaDeviceInfo;
const microphone = { deviceId: 'mic', kind: 'audioinput' } as MediaDeviceInfo;

/** A track the test can end, which records whether it was stopped */
class FakeTrack extends EventTarget {
  readonly stop = vi.fn();

  constructor(readonly id: string) {
    super();
  }
}

/** `navigator.mediaDevices` with devices and tracks the test controls */
class FakeMediaDevices extends EventTarget {
  devices: MediaDeviceInfo[] = [camera];
  readonly tracks: FakeTrack[] = [];
  readonly enumerateDevices = vi.fn(() => Promise.resolve([...this.devices]));
  readonly getUserMedia = vi.fn((constraints: MediaStreamConstraints) => {
    const track = new FakeTrack(JSON.stringify(constraints));

    this.tracks.push(track);

    return Promise.resolve({ getTracks: () => [track] });
  });

  change(devices: MediaDeviceInfo[]): void {
    this.devices = devices;
    this.dispatchEvent(new Event('devicechange'));
  }
}

describe('media signals', () => {
  let fake: FakeMediaDevices;
  let injector: Injector;

  beforeEach(() => {
    fake = new FakeMediaDevices();
    vi.stubGlobal('navigator', { mediaDevices: fake });
    injector = TestBed.inject(Injector);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('mediaDevicesSignal', () => {
    it('is empty first, then follows the device list', async () => {
      const devices = mediaDevicesSignal({ injector });

      expect(devices()).toEqual([]);

      await flush();
      expect(devices()).toEqual([camera]);

      fake.change([camera, microphone]);
      await flush();
      expect(devices()).toEqual([camera, microphone]);
    });

    it('stops listening when its injector is destroyed', async () => {
      mediaDevicesSignal({ injector });
      await flush();

      TestBed.resetTestingModule();
      fake.change([microphone]);
      await flush();

      expect(fake.enumerateDevices).toHaveBeenCalledTimes(1);
    });
  });

  describe('userMediaTrackSignal', () => {
    it('opens a track for the constraints, and none without', async () => {
      const constraints = signal<UserMediaTrackConstraints | null>(null);
      const track = userMediaTrackSignal(constraints, { injector });

      TestBed.tick();
      await flush();
      expect(track()).toBeNull();
      expect(fake.getUserMedia).not.toHaveBeenCalled();

      constraints.set({ video: true });
      TestBed.tick();
      await flush();

      expect(track()).toBe(fake.tracks[0]);
      expect(track.error()).toBeUndefined();
    });

    it('stops the old track when the constraints change', async () => {
      const constraints = signal<UserMediaTrackConstraints | null>({ audio: true });
      const track = userMediaTrackSignal(constraints, { injector });

      TestBed.tick();
      await flush();
      constraints.set({ video: true });
      TestBed.tick();
      await flush();

      expect(fake.tracks[0]!.stop).toHaveBeenCalled();
      expect(track()).toBe(fake.tracks[1]);
    });

    it('turns null when the track ends', async () => {
      const track = userMediaTrackSignal(signal({ audio: true }), { injector });

      TestBed.tick();
      await flush();
      fake.tracks[0]!.dispatchEvent(new Event('ended'));
      await flush();

      expect(track()).toBeNull();
    });

    it('reports why opening failed', async () => {
      const denied = new DOMException('Permission denied', 'NotAllowedError');

      fake.getUserMedia.mockReturnValueOnce(Promise.reject(denied));

      const track = userMediaTrackSignal(signal({ video: true }), { injector });

      TestBed.tick();
      await flush();

      expect(track()).toBeNull();
      expect(track.error()).toBe(denied);
    });

    it('stops the track when its injector is destroyed', async () => {
      userMediaTrackSignal(signal({ video: true }), { injector });
      TestBed.tick();
      await flush();

      TestBed.resetTestingModule();

      expect(fake.tracks[0]!.stop).toHaveBeenCalled();
    });
  });
});
