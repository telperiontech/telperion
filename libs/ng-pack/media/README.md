# @telperion/ng-pack/media

Media devices, camera/microphone tracks, the stream that plays them and the audio level of a track as Angular signals, built on the async iterators of `@telperion/dom-utils`.

## Motivation

Listing devices and opening tracks takes `devicechange` listeners, `getUserMedia` promises, `ended` listeners and `track.stop()` calls that must all be undone when a component goes away or the selected device changes. These signals do it for you: they follow the injection context and the constraints you give them.

## `mediaDevicesSignal`

The device list: `[]` at first, then the current list, read again on every `devicechange`. Listening stops when the injection context is destroyed.

```typescript
import { computed, Injectable } from '@angular/core';
import { mediaDevicesSignal } from '@telperion/ng-pack/media';

@Injectable({ providedIn: 'root' })
export class DeviceService {
  readonly devices = mediaDevicesSignal();
  readonly cameras = computed(() => this.devices().filter(device => device.kind === 'videoinput'));
  readonly microphones = computed(() => this.devices().filter(device => device.kind === 'audioinput'));
}
```

Before the user grants a permission, browsers report devices without ids or labels.

`mediaDevicesSignal(options?: { injector?: Injector }): Signal<MediaDeviceInfo[]>`

## `userMediaTrackSignal`

A camera or microphone track for the current constraints (one kind: `audio` or `video`).

```typescript
import { computed, Injectable, signal } from '@angular/core';
import { userMediaTrackSignal } from '@telperion/ng-pack/media';

@Injectable()
export class MediaService {
  readonly cameraId = signal<string | null>(null);

  readonly camera = userMediaTrackSignal(computed(() => {
    const deviceId = this.cameraId();

    return deviceId ? { video: { deviceId: { exact: deviceId } } } : null;
  }));

  readonly cameraDenied = computed(() => (this.camera.error() as DOMException | undefined)?.name === 'NotAllowedError');
}
```

- `null` without constraints, while the track opens, after it ended (device unplugged, permission revoked) and when opening failed
- `error()` holds the `getUserMedia` error of the last attempt (`undefined` otherwise)
- When the constraints change, the old track is stopped before the new one opens; when the injection context is destroyed, the track is stopped

`userMediaTrackSignal(constraints: Signal<UserMediaTrackConstraints | null | undefined>, options?: { injector?: Injector }): UserMediaTrackSignal`

## `mediaStreamSignal`

The stream that plays the given tracks, for `<video [srcObject]>` or `<audio [srcObject]>`.

```typescript
import { Component, signal } from '@angular/core';
import { mediaStreamSignal, userMediaTrackSignal } from '@telperion/ng-pack/media';

@Component({
  selector: 'app-preview',
  template: `<video [srcObject]="stream()" autoplay muted></video>`,
})
export class Preview {
  readonly camera = userMediaTrackSignal(signal({ video: true }));
  readonly microphone = userMediaTrackSignal(signal({ audio: true }));
  readonly stream = mediaStreamSignal(this.camera, this.microphone);
}
```

- `null` tracks are left out; `null` while every track is `null`
- A new `MediaStream` whenever a track changes; the same one while the tracks stay the same
- Needs no injection context: it is a plain `computed`

`mediaStreamSignal(...tracks: Signal<MediaStreamTrack | null>[]): Signal<MediaStream | null>`

## `audioLevelSignal`

The loudness of an audio track: the RMS of its samples, from 0 (silence) to 1 (full scale), read every `interval` ms (default 100). Built on `audioLevel` from `@telperion/dom-utils/media/audio`.

```typescript
import { Component, signal } from '@angular/core';
import { audioLevelSignal, userMediaTrackSignal } from '@telperion/ng-pack/media';

@Component({
  selector: 'app-microphone-meter',
  template: `<meter [value]="level()" max="0.3"></meter>`,
})
export class MicrophoneMeter {
  readonly microphone = userMediaTrackSignal(signal({ audio: true }));
  readonly level = audioLevelSignal(this.microphone);
}
```

- `0` without a track, before the first reading, after the track ended and when it cannot be measured (no Web Audio)
- When the track changes, the old one is no longer measured; measuring stops when the injection context is destroyed. The track itself is never stopped
- Every measurement shares one `AudioContext`, open only while some track is measured. Browsers start it only after a user gesture on the page; until then the level is 0
- Chrome feeds a **remote WebRTC track** into Web Audio only while a media element also plays it: attach its stream to an `<audio>` or `<video>` element (muted is enough), or the level stays 0
- For an Observable instead of a signal, use `fromAbortable(signal => audioLevel(track, { signal }))`; to tell speech from noise, pipe it through `exponentialMovingAverage` and `holdTrue` from `@telperion/rx-utils/operators`

`audioLevelSignal(track: Signal<MediaStreamTrack | null | undefined>, options?: { interval?: number; fftSize?: number; injector?: Injector }): Signal<number>`
