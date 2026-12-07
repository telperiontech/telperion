import { useState } from 'react';
import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useAutoFetch } from '@telperion/react-utils/hooks/fetch/auto-fetch.hook';
import { useFetch } from '@telperion/react-utils/hooks/fetch/fetch.hook';
import { useSubscribe } from '@telperion/react-utils/hooks/subscribe.hook';
import { exhaustMap, from, Subject } from 'rxjs';
import type { Book } from '../server/books';
import { ServerLog } from '../ServerLog';

/**
 * `useAutoFetch` loads books on every change of the query (and aborts the previous request);
 * `useFetch` posts a new one, then the list reloads.
 */
export function FetchDemo() {
	const [query, setQuery] = useState('');
	const [books, reload] = useAutoFetch<Book[], undefined, undefined, { q: string }>('api/books', { query: { q: query } }, [], [query]);
	const addBook = useFetch<Book, Pick<Book, 'title'>>('api/books', { method: 'POST' });
	const additions$ = useConstant(() => new Subject<{ title: string; form: HTMLFormElement }>());

	useSubscribe(
		additions$.pipe(exhaustMap(({ title, form }) => from(addBook({ body: { title } }).then(() => (form.reset(), reload()))))),
		() => undefined,
		[addBook, reload],
	);

	return (
		<div className="lab-grid">
			<section className="lab-card">
				<input className="lab-input" placeholder="Search books…" aria-label="Search books" onChange={(event) => setQuery(event.target.value)} />
				<ul className="lab-list">
					{books.map((book) => (
						<li key={book.id}>
							<strong>{book.title}</strong> <span className="lab-muted">{book.author}</span>
						</li>
					))}
				</ul>
				<form
					className="lab-row"
					onSubmit={(event) => {
						event.preventDefault();
						additions$.next({ title: String(new FormData(event.currentTarget).get('title')), form: event.currentTarget });
					}}
				>
					<input name="title" required className="lab-input" placeholder="New title" aria-label="New title" />
					<button className="lab-button">Add</button>
				</form>
			</section>
			<ServerLog />
		</div>
	);
}
