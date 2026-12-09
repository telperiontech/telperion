import { ChangeDetectionStrategy, Component } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LabServer } from './lab-server';

/** The requests the demo API answered for this frame, newest first */
@Component({
	selector: 'lab-server-log',
	template: `
		<section class="lab-card" aria-label="Server log">
			<h3>Server log</h3>
			<ol class="lab-log">
				@for (record of log(); track record.id) {
					<li>
						<span class="lab-method">{{ record.method }}</span>
						<code>{{ record.path }}</code>
						<span class="lab-status" [class]="'lab-status-' + record.status.toString()[0] + 'xx'">{{ record.status }}</span>
						@if (record.note) {
							<span class="lab-muted">{{ record.note }}</span>
						}
					</li>
				}
			</ol>
			@if (!log().length) {
				<p class="lab-muted">No requests yet.</p>
			}
		</section>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerLog {
	protected readonly log = toSignal(LabServer.api.log$, { initialValue: [] });
}
