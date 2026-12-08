import { JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import {
	CheckListDirective,
	CheckOptionDirective,
	ModelArrayDirective,
	ModelItemDirective,
	ResetOnDirective,
	ValidSubmitDirective,
	ValueChangeDirective,
} from '@telperion/ng-pack/forms';
import { Subject } from 'rxjs';
import type { Board } from '../server/board-routes';
import { ServerLog } from '../server-log';

/**
 * A template-driven form whose logic is all in the template: a checkbox list, rows of links the
 * array directive keeps, the live value, a valid submit to an action and a reset once it succeeds.
 */
@Component({
	selector: 'lab-forms-demo',
	imports: [
		FormsModule,
		JsonPipe,
		ValidSubmitDirective,
		ValueChangeDirective,
		ResetOnDirective,
		CheckListDirective,
		CheckOptionDirective,
		ModelArrayDirective,
		ModelItemDirective,
		ServerLog,
	],
	template: `
		<div class="lab-grid">
			<section class="lab-card">
				<form class="lab-form" (tngValidSubmit)="create.run($event)" (tngValueChange)="values.next($event)" [tngResetOn]="create.succeeded">
					<label class="lab-label">
						Name
						<input name="name" ngModel required minlength="3" #name="ngModel" class="lab-input" />
					</label>
					@if (name.touched && name.invalid) {
						<p class="lab-error">At least 3 characters.</p>
					}

					<fieldset tngCheckList name="collections" ngModel required #collections="ngModel" class="lab-fieldset">
						<legend class="lab-label">Collections</legend>
						@for (collection of collectionNames; track collection) {
							<label class="lab-choice"><input type="checkbox" tngCheckOption [value]="collection" /> {{ collection }}</label>
						}
					</fieldset>
					@if (collections.touched && collections.invalid) {
						<p class="lab-error">Pick at least one.</p>
					}

					<div tngModelArray="links" #links="tngModelArray" class="lab-form">
						<span class="lab-label">Links</span>
						@for (link of links.items(); track link) {
							<fieldset tngModelItem class="lab-row lab-fieldset">
								<input name="label" ngModel required class="lab-input" placeholder="Label" aria-label="Link label" />
								<input name="url" ngModel required type="url" pattern="https?://.+" class="lab-input" placeholder="https://…" aria-label="Link URL" />
								<button type="button" class="lab-button lab-button-quiet" (click)="links.remove(link)">Remove</button>
							</fieldset>
						}
						<button type="button" class="lab-button lab-button-quiet" (click)="links.add({})">Add a link</button>
					</div>

					<div class="lab-row">
						<button type="submit" class="lab-button" [disabled]="create.pending()">{{ create.pending() ? 'Saving…' : 'Create board' }}</button>
					</div>
					@if (create.message(); as message) {
						<p class="lab-error" role="alert">{{ message }}</p>
					}
				</form>
			</section>
			<div class="lab-form">
				<section class="lab-card" aria-label="Form value">
					<h3>Form value</h3>
					<pre class="lab-code">{{ value() | json }}</pre>
				</section>
				<section class="lab-card" aria-label="Boards">
					<h3>Boards</h3>
					<ul class="lab-list">
						@for (board of boards(); track board.id) {
							<li>
								<strong>{{ board.name }}</strong>&ngsp;<span class="lab-muted">{{ board.collections.join(', ') }} · {{ board.links.length }} links</span>
							</li>
						}
					</ul>
					@if (!boards().length) {
						<p class="lab-muted">No boards yet.</p>
					}
				</section>
				<lab-server-log />
			</div>
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormsDemo {
	protected readonly collectionNames = ['Movies', 'Books', 'Music'];

	/** The form's value on every change; the template owns the controls */
	protected readonly values = new Subject<Partial<Board>>();
	protected readonly value = toSignal(this.values, { initialValue: {} });

	protected readonly boards = fetcherSignal<Board[]>({ url: 'api/boards', fallback: [] });

	protected readonly create = actionSignal({
		request: (board: Omit<Board, 'id'>, { http }) => http.post<Board>('api/boards', board),
		reloads: [this.boards],
	});
}
