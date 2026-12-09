import { ApiReplies, type ApiRoutes } from '@osw/lab/server';
import { DemoToken } from '../../demos';
import { BOOKS, type Book } from './books';

/** The demos' routes: books to search and add, a profile behind a bearer token, and the endpoint that issues tokens */
export class DemoRoutes {
	/** Books added through the demo; kept while the Service Worker runs */
	static readonly #added: Book[] = [];

	static #books(): readonly Book[] {
		return [...BOOKS, ...DemoRoutes.#added];
	}

	static readonly routes: ApiRoutes = {
		'GET books': async (_request, url) => {
			const query = (url.searchParams.get('q') ?? '').trim().toLowerCase();
			const books = DemoRoutes.#books().filter((book) => `${book.title} ${book.author}`.toLowerCase().includes(query));

			return ApiReplies.json(200, books, `${books.length} books`);
		},

		'POST books': async (request) => {
			const { title = '', author = 'Unknown' } = (await request.json()) as Partial<Book>;
			const book = { id: DemoRoutes.#books().length + 1, title: title.trim(), author };

			DemoRoutes.#added.push(book);

			return ApiReplies.json(201, book, `added #${book.id}`);
		},

		'GET profile': async (request) => {
			const remaining = DemoToken.remaining(request.headers.get('authorization'));

			return remaining
				? ApiReplies.json(200, { name: 'Ada Lovelace', role: 'Analyst' }, `token valid for ${Math.round(remaining / 1000)} s`)
				: ApiReplies.json(401, { error: 'Unauthorized' }, 'token expired');
		},

		'POST token': async () => ApiReplies.json(200, { token: DemoToken.issue() }, 'issued a token'),
	};
}
