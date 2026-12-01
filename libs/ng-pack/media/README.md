# @telperion/ng-pack/media

Media devices and camera/microphone tracks as Angular signals, built on the async iterators of `@telperion/dom-utils`.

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
