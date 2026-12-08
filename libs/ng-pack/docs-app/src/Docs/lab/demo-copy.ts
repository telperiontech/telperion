import type { DemoName } from '../../demos';

/** What the docs page shows above a demo's frame: its title, and the gist of the code the frame runs */
export interface DemoCopy {
	title: string;
	code: string;
}

export const DEMO_COPY: Record<DemoName, DemoCopy> = {
	storage: {
		title: 'One key, two components',
		code: `// The editor: each change is an action run that writes the key
readonly todos = localStorageSignal<string[]>('todos', 'items');
readonly push = actionSignal({ request: async (todo: string) => this.todos.set([...(this.todos() ?? []), todo]) });

// Another component: the same key, read
readonly count = computed(() => this.#todos()?.length ?? 0);

<form (tngValidSubmit)="push.run($event.todo)" [tngResetOn]="push.succeeded">
  <input name="todo" ngModel required />
</form>`,
	},
	fetch: {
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
	},
};
