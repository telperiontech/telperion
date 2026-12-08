import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { mediaDevicesSignal, userMediaTrackSignal } from '@telperion/ng-pack/media';

/**
 * The camera as a signal: on while its checkbox is checked, stopped when unchecked or when the
 * demo goes away. The device list fills in its labels once the permission is granted.
 */
@Component({
	selector: 'lab-media-demo',
	template: `
		<div class="lab-grid">
			<section class="lab-card">
				<label class="lab-choice"><input type="checkbox" [checked]="cameraOn()" (change)="cameraOn.set(!cameraOn())" /> Camera</label>
				<video class="lab-video" [srcObject]="stream()" autoplay muted playsinline></video>
				@if (camera.error(); as error) {
					<p class="lab-error" role="alert">{{ errorText(error) }}</p>
				}
				<p class="lab-muted">Track <code>{{ camera()?.label || (cameraOn() ? 'opening…' : 'none') }}</code></p>
			</section>
			<section class="lab-card">
				<h3>Devices</h3>
				<ul class="lab-list">
					@for (device of devices(); track $index) {
						<li><span class="lab-method">{{ device.kind }}</span>&ngsp;<span>{{ device.label || 'label hidden until a permission is granted' }}</span></li>
					}
				</ul>
				@if (!devices().length) {
					<p class="lab-muted">No devices.</p>
				}
			</section>
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MediaDemo {
	protected readonly cameraOn = signal(false);
	protected readonly camera = userMediaTrackSignal(computed(() => (this.cameraOn() ? { video: true } : null)));
	protected readonly stream = computed(() => MediaDemo.streamOf(this.camera()));
	protected readonly devices = mediaDevicesSignal();

	/** The track as the stream a `<video>` plays, none without a track */
	private static streamOf(track: MediaStreamTrack | null): MediaStream | null {
		return track && new MediaStream([track]);
	}

	protected errorText(error: unknown): string {
		return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
	}
}
