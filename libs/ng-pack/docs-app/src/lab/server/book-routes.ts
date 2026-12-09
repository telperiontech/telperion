import { ApiReplies, type ApiRoutes } from '@osw/lab/server';
import { BOOKS, type Book } from './books';

/** The fetch demo's books: search them, add one */
export class BookRoutes {
	/** Books added through the demo; kept while the Service Worker runs */
	static readonly #added: Book[] = [];

	static #books(): readonly Book[] {
		return [...BOOKS, ...BookRoutes.#added];
	}

	static readonly routes: ApiRoutes = {
		'GET books': async (_request, url) => {
			const query = (url.searchParams.get('q') ?? '').trim().toLowerCase();
			const books = BookRoutes.#books().filter((book) => `${book.title} ${book.author}`.toLowerCase().includes(query));

			return ApiReplies.json(200, books, `${books.length} books`);
		},

		'POST books': async (request) => {
			const { title = '', author = 'Unknown' } = (await request.json()) as Partial<Book>;
			const trimmed = title.trim();

			if (BookRoutes.#books().some((book) => book.title.toLowerCase() === trimmed.toLowerCase())) {
				return ApiReplies.json(409, { message: `“${trimmed}” is already in the catalog` }, 'duplicate title');
			}

			const book = { id: BookRoutes.#books().length + 1, title: trimmed, author };

			BookRoutes.#added.push(book);

			return ApiReplies.json(201, book, `added #${book.id}`);
		},
	};
}
