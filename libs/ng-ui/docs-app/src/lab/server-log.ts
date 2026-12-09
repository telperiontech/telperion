import { ChangeDetectionStrategy, Component } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LabServer } from './lab-server';

/** The requests the demo API answered for this frame, newest first */
@Component({
	selector: 'lab-server-log',
	template: `
		<section class="lab-card" aria-label="Server log">
			<h3 class="lab-heading">Server log</h3>
			<ol class="grid gap-1 font-mono text-xs">
				@for (record of log(); track record.id) {
					<li class="flex flex-wrap items-baseline gap-2">
						<span class="font-semibold">{{ record.method }}</span>
						<code class="break-all">{{ record.path }}</code>
						<span [class]="record.status < 400 ? 'text-success-700' : 'text-danger'">{{ record.status }}</span>
						@if (record.note) {
							<span class="text-neutral-500">{{ record.note }}</span>
						}
					</li>
				} @empty {
					<li class="text-neutral-500">No requests yet.</li>
				}
			</ol>
		</section>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerLog {
	protected readonly log = toSignal(LabServer.api.log$, { initialValue: [] });
}
