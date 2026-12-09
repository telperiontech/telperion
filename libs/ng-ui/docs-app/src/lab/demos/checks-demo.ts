import { JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import '@telperion/elements/button';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { Subject } from 'rxjs';

/** A segmented choice, a check group whose value is a list, and a required checkbox */
@Component({
	selector: 'lab-checks-demo',
	imports: [FieldModule, JsonPipe],
	schemas: [CUSTOM_ELEMENTS_SCHEMA],
	template: `
		<div class="lab-grid">
			<form class="lab-card" (tngValidSubmit)="submits.next($event)" (tngValueChange)="values.next($event)">
				<tui-choice-field label="Plan">
					@for (plan of plans; track plan) {
						<label><input type="radio" name="plan" ngModel [value]="plan" required /> {{ plan }}</label>
					}
				</tui-choice-field>
				<tui-check-group label="Teams" hint="Up to two" name="teams" ngModel required maxlength="2">
					@for (team of teams; track team) {
						<tui-check-field [label]="team"><input type="checkbox" tngCheckOption [value]="team" /></tui-check-field>
					}
				</tui-check-group>
				<tui-check-field label="I accept the terms">
					<input type="checkbox" name="terms" ngModel required />
				</tui-check-field>
				<div><tp-button type="submit" color="primary">Continue</tp-button></div>
			</form>
			<div class="grid gap-3">
				<section class="lab-card" aria-label="Form value">
					<h3 class="lab-heading">Form value</h3>
					<pre class="lab-code">{{ value() | json }}</pre>
				</section>
				<section class="lab-card" aria-label="Submitted">
					<h3 class="lab-heading">Submitted</h3>
					@if (submitted(); as submitted) {
						<pre class="lab-code">{{ submitted | json }}</pre>
					} @else {
						<p class="text-neutral-500">Nothing yet: submit the form.</p>
					}
				</section>
			</div>
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChecksDemo {
	protected readonly plans = ['Free', 'Team', 'Enterprise'];
	protected readonly teams = ['Design', 'Platform', 'Research', 'Support'];

	protected readonly values = new Subject<object>();
	protected readonly value = toSignal(this.values, { initialValue: {} });

	protected readonly submits = new Subject<object>();
	protected readonly submitted = toSignal(this.submits, { initialValue: null });
}
