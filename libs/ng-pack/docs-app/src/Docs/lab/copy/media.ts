import type { DemoCopy } from '../demo-copy';

export const MEDIA_COPY: DemoCopy = {
	title: 'The camera as a signal',
	allow: 'camera',
	code: `readonly cameraOn = signal(false);
readonly camera = userMediaTrackSignal(computed(() => (this.cameraOn() ? { video: true } : null)));
readonly stream = mediaStreamSignal(this.camera);
readonly devices = mediaDevicesSignal();

<input type="checkbox" [checked]="cameraOn()" (change)="cameraOn.set(!cameraOn())" />
<video [srcObject]="stream()" autoplay muted playsinline></video>
@if (camera.error(); as error) { <p role="alert">{{ error }}</p> }`,
};
