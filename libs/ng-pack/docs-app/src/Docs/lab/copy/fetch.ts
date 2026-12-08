import type { DemoCopy } from '../demo-copy';

export const FETCH_COPY: DemoCopy = {
	title: 'Search and add',
	code: `readonly searches = new Subject<{ q?: string }>();
readonly #query = toSignal(this.searches.pipe(map(({ q }) => (q ?? '').trim()), debounceTime(250), distinctUntilChanged()), { initialValue: '' });

readonly books = fetcherSignal<Book[]>({ url: 'api/books', queryParams: computed(() => ({ q: this.#query() })), fallback: [] });

readonly add = actionSignal({
  request: (book: Pick<Book, 'title'>, { http }) => http.post<Book>('api/books', book),
  reloads: [this.books],
});

<form (tngValueChange)="searches.next($event)"><input type="search" name="q" ngModel /></form>
<form (tngValidSubmit)="add.run($event)" [tngResetOn]="add.succeeded">…</form>
@if (add.message(); as message) { <p role="alert">{{ message }}</p> }`,
};
