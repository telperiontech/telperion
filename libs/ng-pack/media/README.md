# @telperion/ng-pack/media

Media devices, camera/microphone tracks, screen captures, the stream that plays them and the audio level of a track as Angular signals, built on the async iterators of `@telperion/dom-utils`.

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

## `displayMediaTracksSignal`

A screen capture (`getDisplayMedia`): the video track of the screen, window or tab the user picks and, when shared with it, the audio track.

Unlike a camera, a screen share is asked for by an event, not held as a state: the browser can end it by itself (its own "Stop sharing"), and its picker opens only inside a user gesture. So this signal is driven by a stream of requests, and the capture starts synchronously with each one: emit from the click handler itself.

```typescript
import { Injectable } from '@angular/core';
import { displayMediaSupported } from '@telperion/dom-utils/media/display-media-tracks';
import { displayMediaTracksSignal, mediaStreamSignal } from '@telperion/ng-pack/media';
import { Subject } from 'rxjs';

@Injectable()
export class MediaService {
  readonly canShareScreen = displayMediaSupported();

  /** The options of `getDisplayMedia` to share with, `null` to stop sharing */
  readonly screenRequests = new Subject<DisplayMediaStreamOptions | null>();
  readonly screen = displayMediaTracksSignal(this.screenRequests);
  readonly screenPreview = mediaStreamSignal(this.screen.video);
}
```

```html
@if (media.canShareScreen) {
  <button (click)="media.screenRequests.next({ audio: true })">Share screen</button>
  <button (click)="media.screenRequests.next(null)">Stop sharing</button>
}
<video [srcObject]="media.screenPreview()" autoplay muted></video>
```

- A request with options (`{}` for video only, `{ audio: true }` to also ask for the tab's or system's sound) opens the picker; `null`/`undefined` is a request to stop. Each request stops the capture before it
- The signal is `{ video, audio }`, and `null` while nothing is shared: before the first request, while the user picks, after a request to stop, after the capture ended by itself and when opening failed
- `video()` and `audio()` are the tracks on their own, e.g. one for each WebRTC sender. `audio()` is `null` when the capture has no sound (not asked for, not given for the picked surface, left unticked), and turns `null` when the audio track ends before the video. When the video track ends, the capture is over and the audio track is stopped
- `error()` holds the error of the last request (`undefined` otherwise): a `NotAllowedError` when the user dismissed the picker, a `TypeError` where the browser has no screen capture
- The capture is stopped when the injection context is destroyed, so the browser's sharing bar never stays on
- Tests have no picker: provide `DISPLAY_MEDIA_CAPTURE` with a capture of your own

```typescript
TestBed.configureTestingModule({
  providers: [{ provide: DISPLAY_MEDIA_CAPTURE, useValue: async function* () { yield { video, audio: null }; } }],
});
```

`displayMediaTracksSignal(requests: Observable<DisplayMediaStreamOptions | null | undefined>, options?: { injector?: Injector }): DisplayMediaTracksSignal`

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
