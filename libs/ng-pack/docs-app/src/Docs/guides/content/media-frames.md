## Camera and microphone tracks

`userMediaTrackSignal()` from `@telperion/ng-pack/media` opens a track for the constraints a signal gives, and is `null` while there are none. When the constraints change, the old track stops and a new one opens; when the injection context is destroyed, the track stops. `error()` says why opening failed, e.g. a `NotAllowedError` when the permission was refused.

```ts
import { mediaDevicesSignal, userMediaTrackSignal } from '@telperion/ng-pack/media';

export class CameraPreview {
  readonly cameraId = signal<string | null>(null);
  readonly camera = userMediaTrackSignal(computed(() => {
    const deviceId = this.cameraId();

    return deviceId ? { video: { deviceId: { exact: deviceId } } } : null;
  }));

  readonly devices = mediaDevicesSignal();
  readonly cameras = computed(() => this.devices().filter((device) => device.kind === 'videoinput'));
}
```

`mediaDevicesSignal()` is the device list, updated on every `devicechange`. Until a permission is granted, browsers list devices without ids or labels.

<!-- demo: media -->

The frame is allowed the camera (`allow="camera"`); your browser asks for the permission when you check the box. Unchecking it stops the track, and the camera light goes off.

## Screen sharing

`displayMediaTracksSignal()` captures a screen, window or tab. A share is asked for by an event, not held as a state: the browser can end it by itself with its own "Stop sharing", and its picker opens only inside a user gesture. So the signal takes a stream of requests, and the capture starts within each one.

```ts
import { displayMediaTracksSignal, mediaStreamSignal } from '@telperion/ng-pack/media';

export class ScreenShare {
  readonly requests = new Subject<DisplayMediaStreamOptions | null>();
  readonly screen = displayMediaTracksSignal(this.requests);
  readonly preview = mediaStreamSignal(this.screen.video);
}
```

```html
<button (click)="requests.next({ audio: true })">Share screen</button>
<button (click)="requests.next(null)">Stop sharing</button>
<video [srcObject]="preview()" autoplay muted></video>
```

`screen.video()` and `screen.audio()` are the tracks on their own; `audio()` is `null` when the user shared no sound. Both are `null` while nothing is shared, and `screen.error()` says why opening failed, e.g. a `NotAllowedError` when the picker was dismissed. `displayMediaSupported()` from `@telperion/dom-utils/media` tells whether the browser can capture a screen at all.

## Iframes sized to their page

Two directives from `@telperion/ng-pack/iframe-auto-size` size an `<iframe>` to the page inside it, across origins. In the framed page, `tngIframeAutoSizeClient` reports the size of an element; in the framing page, `tngIframeAutoSize` on the `<iframe>` receives it on the same channel.

```html
<!-- the framing page -->
<iframe src="https://auth.example.com/login" tngIframeAutoSize="auth"></iframe>

<!-- the framed page, at auth.example.com -->
<main tngIframeAutoSizeClient="auth">…</main>
```

By default the size goes to the frame's `--iframe-width` and `--iframe-height` CSS variables, so the frame's styles decide how to use it:

```css
iframe { width: 100%; height: var(--iframe-height, 0); }
```

`[tngIframeAutoSizeApply]` applies the size some other way instead, and `tngIframeAutoSizeBox` picks the box the framed page measures.

<!-- demo: iframe -->

Both pages run in the demo frame: the framing page holds an iframe of the framed page, which grows and shrinks as you add and remove lines.
