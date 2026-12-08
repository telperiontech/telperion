import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { forkJoin } from 'rxjs';
import { ServerLog } from '../server-log';
import { DemoSession } from './demo-session';

/**
 * Three `@@` requests at once with a missing or expired token: each fails with 401, they share one
 * `refresh()` through `@/auth/refresh`, and are sent again with the new token.
 */
@Component({
	selector: 'lab-http-demo',
	imports: [ServerLog],
	template: `
		<div class="lab-grid">
			<section class="lab-card">
				<p class="lab-row">Token <code>{{ session.token() ?? 'none' }}</code></p>
				<div class="lab-row">
					<button type="button" class="lab-button" (click)="load.run()" [disabled]="load.pending()">{{ load.pending() ? 'Loading…' : 'Load all three' }}</button>
					<button type="button" class="lab-button lab-button-quiet" (click)="expire.run()" [disabled]="expire.pending()">Expire the token</button>
				</div>
				@if (load(); as account) {
					<dl class="lab-facts">
						<dt>Profile</dt>
						<dd>{{ account.profile.name }}, {{ account.profile.role }}</dd>
						<dt>Projects</dt>
						<dd>{{ account.projects.join(', ') }}</dd>
						<dt>Invoices</dt>
						<dd>{{ account.invoices.join(', ') }}</dd>
					</dl>
				}
				@if (load.message(); as message) {
					<p class="lab-error" role="alert">{{ message }}</p>
				}
			</section>
			<lab-server-log />
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HttpDemo {
	protected readonly session = inject(DemoSession);

	protected readonly load = actionSignal({
		request: (_: void, { http }) =>
			forkJoin({
				profile: http.get<{ name: string; role: string }>('@@/profile'),
				projects: http.get<string[]>('@@/projects'),
				invoices: http.get<string[]>('@@/invoices'),
			}),
	});

	protected readonly expire = actionSignal({ request: (_: void, { http }) => http.post('@/auth/expire', null) });
}
