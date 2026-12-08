import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { ResetOnDirective, ValidSubmitDirective, ValueChangeDirective } from '@telperion/ng-pack/forms';
import { debounceTime, distinctUntilChanged, map, Subject } from 'rxjs';
import type { Book } from '../server/books';
import { ServerLog } from '../server-log';

/**
 * `fetcherSignal` loads books again on every change of the search; `actionSignal` adds one, and
 * stays pending until the list has reloaded. A title already in the catalog fails with the
 * server's message.
 */
@Component({
	selector: 'lab-fetch-demo',
	imports: [FormsModule, ValueChangeDirective, ValidSubmitDirective, ResetOnDirective, ServerLog],
	template: `
		<div class="lab-grid">
			<section class="lab-card">
				<form (tngValueChange)="searches.next($event)">
					<input type="search" name="q" ngModel class="lab-input" placeholder="Search books…" aria-label="Search books" />
				</form>
				<ul class="lab-list" [attr.aria-busy]="books.loading()">
					@for (book of books(); track book.id) {
						<li>
							<strong>{{ book.title }}</strong>&ngsp;<span class="lab-muted">{{ book.author }}</span>
						</li>
					} @empty {
						<li class="lab-muted">{{ books.loading() ? 'Loading…' : 'No books found.' }}</li>
					}
				</ul>
				<form class="lab-row" (tngValidSubmit)="add.run($event)" [tngResetOn]="add.succeeded">
					<input name="title" ngModel required class="lab-input" placeholder="New title" aria-label="New title" />
					<button type="submit" class="lab-button" [disabled]="add.pending()">{{ add.pending() ? 'Adding…' : 'Add' }}</button>
				</form>
				@if (add.message(); as message) {
					<p class="lab-error" role="alert">{{ message }}</p>
				}
			</section>
			<lab-server-log />
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FetchDemo {
	/** The search form's value on every change; the template owns the field */
	protected readonly searches = new Subject<{ q?: string }>();
	readonly #query = toSignal(
		this.searches.pipe(
			map(({ q }) => (q ?? '').trim()),
			debounceTime(250),
			distinctUntilChanged(),
		),
		{ initialValue: '' },
	);

	protected readonly books = fetcherSignal<Book[]>({ url: 'api/books', queryParams: computed(() => ({ q: this.#query() })), fallback: [] });

	protected readonly add = actionSignal({
		request: (book: Pick<Book, 'title'>, { http }) => http.post<Book>('api/books', book),
		reloads: [this.books],
	});
}
