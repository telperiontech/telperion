import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import '@telperion/elements/button';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { scan } from 'rxjs';
import type { Member, MemberInvite } from '../../demos';
import { ServerLog } from '../server-log';

/**
 * A form with no form code in the component: the valid value goes to an action, whose state drives
 * the button, the error and the reset. Invite an existing address to see the server refuse it.
 */
@Component({
	selector: 'lab-form-demo',
	imports: [FieldModule, ServerLog],
	schemas: [CUSTOM_ELEMENTS_SCHEMA],
	template: `
		<div class="lab-grid">
			<form class="lab-card" (tngValidSubmit)="invite.run($event)" [tngResetOn]="invite.succeeded">
				<tui-field label="Name"><input name="name" ngModel required minlength="2" autocomplete="off" /></tui-field>
				<tui-field label="Email" hint="ada.lovelace@example.com is taken">
					<input type="email" name="email" ngModel required email autocomplete="off" />
				</tui-field>
				<tui-choice-field label="Role">
					@for (role of roles; track role) {
						<label><input type="radio" name="role" ngModel [value]="role" required /> {{ role }}</label>
					}
				</tui-choice-field>
				<tui-check-group label="Teams" name="teams" ngModel required>
					@for (team of teams; track team) {
						<tui-check-field [label]="team"><input type="checkbox" tngCheckOption [value]="team" /></tui-check-field>
					}
				</tui-check-group>
				<div class="flex items-center gap-3">
					<tp-button type="submit" color="primary" [disabled]="invite.pending()">{{ invite.pending() ? 'Inviting…' : 'Invite' }}</tp-button>
					@if (invite.message(); as message) {
						<p class="text-danger" role="alert">{{ message }}</p>
					}
				</div>
			</form>
			<div class="grid gap-3">
				<section class="lab-card" aria-label="Invited">
					<h3 class="lab-heading">Invited</h3>
					<ul class="grid gap-1">
						@for (member of invited(); track member.id) {
							<li>
								<strong>{{ member.name }}</strong>&ngsp;<span class="text-neutral-500">{{ member.role }} · {{ member.teams.join(', ') }}</span>
							</li>
						} @empty {
							<li class="text-neutral-500">Nobody yet.</li>
						}
					</ul>
				</section>
				<lab-server-log />
			</div>
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormDemo {
	protected readonly roles = ['viewer', 'editor', 'owner'];
	protected readonly teams = ['Design', 'Platform', 'Research', 'Support'];

	protected readonly invite = actionSignal({
		request: (invite: MemberInvite, { http }) => http.post<Member>('api/members', invite),
	});

	/** Who this frame invited, newest first */
	protected readonly invited = toSignal(this.invite.succeeded.pipe(scan((members, member: Member) => [member, ...members], [] as Member[])), {
		initialValue: [],
	});
}
