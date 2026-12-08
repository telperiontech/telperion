import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { provideSseClient, sseStateSignal } from '@telperion/ng-pack/sse-client';
import { ServerLog } from '../server-log';

/**
 * One event stream while it is shown: the server ends each connection after a few ticks, and the
 * client reconnects with `Last-Event-ID`, so the numbers go on. Hiding it closes the stream.
 */
@Component({
	selector: 'lab-ticker',
	template: `
		@let status = state().status;
		<p class="lab-row">
			Connection <code>{{ status.type }}</code>
			@if (status.type === 'reconnecting') {
				<span class="lab-muted">in {{ status.delay }} ms</span>
			}
		</p>
		<ol class="lab-log">
			@for (tick of state().events; track tick.id) {
				<li><span class="lab-method">#{{ tick.id }}</span><code>{{ tick.data }}</code></li>
			}
		</ol>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Ticker {
	protected readonly state = sseStateSignal('api/ticks', { keep: 6 });
}

@Component({
	selector: 'lab-sse-demo',
	imports: [Ticker, ServerLog],
	providers: [provideSseClient()],
	template: `
		<div class="lab-grid">
			<section class="lab-card">
				<label class="lab-choice"><input type="checkbox" [checked]="shown()" (change)="shown.set(!shown())" /> Stream open</label>
				@if (shown()) {
					<lab-ticker />
				}
			</section>
			<lab-server-log />
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SseDemo {
	protected readonly shown = signal(true);
}
