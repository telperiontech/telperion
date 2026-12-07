import { LabServiceWorkerScope } from '@osw/lab/server';
import { ApiRecords, DemoToken } from '../../demos';
import { BOOKS, type Book } from './books';

/** What a route answers: a status and a JSON body, and a note for the server log */
interface ApiReply {
	status: number;
	body: unknown;
	note?: string;
}

/** A route of the demo API, by `<METHOD> <path>` */
type Route = (request: Request, url: URL) => Promise<ApiReply>;

/**
 * The demos' HTTP API, inside the lab's Service Worker: books to search and add, a profile behind a
 * bearer token, and the endpoint that issues tokens. Every answer comes after a short latency, as a
 * real server's would, and is reported to the lab page that sent the request.
 */
export class ApiServer {
	static readonly #root = 'api/';
	static readonly #latency = 350;

	/** Books added through the demo; kept while the Service Worker runs */
	static readonly #added: Book[] = [];

	static handles(url: URL, scope: string): boolean {
		return url.href.startsWith(`${scope}${ApiServer.#root}`);
	}

	static async respond(request: Request, scope: string, clientId: string): Promise<Response> {
		const url = new URL(request.url);
		const path = url.pathname.slice(new URL(`${scope}${ApiServer.#root}`).pathname.length);
		const route = ApiServer.#routes[`${request.method} ${path}`] ?? ApiServer.#notFound;
		const [reply] = await Promise.all([route(request, url), new Promise((resolve) => setTimeout(resolve, ApiServer.#latency))]);

		LabServiceWorkerScope.report(clientId, ApiRecords.create({ method: request.method, path: `${path}${url.search}`, status: reply.status, note: reply.note }));

		return Response.json(reply.body, { status: reply.status });
	}

	static #books(): readonly Book[] {
		return [...BOOKS, ...ApiServer.#added];
	}

	static readonly #notFound: Route = async () => ({ status: 404, body: { error: 'Not Found' } });

	static readonly #routes: Record<string, Route> = {
		'GET books': async (_request, url) => {
			const query = (url.searchParams.get('q') ?? '').trim().toLowerCase();
			const books = ApiServer.#books().filter((book) => `${book.title} ${book.author}`.toLowerCase().includes(query));

			return { status: 200, body: books, note: `${books.length} books` };
		},

		'POST books': async (request) => {
			const { title = '', author = 'Unknown' } = (await request.json()) as Partial<Book>;
			const book = { id: ApiServer.#books().length + 1, title: title.trim(), author };

			ApiServer.#added.push(book);

			return { status: 201, body: book, note: `added #${book.id}` };
		},

		'GET profile': async (request) =>
			DemoToken.remaining(request.headers.get('authorization'))
				? { status: 200, body: { name: 'Ada Lovelace', role: 'Analyst' }, note: `token valid for ${Math.round(DemoToken.remaining(request.headers.get('authorization')) / 1000)} s` }
				: { status: 401, body: { error: 'Unauthorized' }, note: 'token expired' },

		'POST token': async () => ({ status: 200, body: { token: DemoToken.issue() }, note: 'issued a token' }),
	};
}
