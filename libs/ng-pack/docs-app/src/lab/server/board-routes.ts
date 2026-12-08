import { ApiReplies, type ApiRoutes } from './api-route';

/** A board of the forms demo */
export interface Board {
	id: number;
	name: string;
	collections: string[];
	links: { label: string; url: string }[];
}

/** The forms demo's boards: list them, add one */
export class BoardRoutes {
	/** Boards added through the demo; kept while the Service Worker runs */
	static readonly #boards: Board[] = [];

	static readonly routes: ApiRoutes = {
		'GET boards': async () => ApiReplies.json(200, BoardRoutes.#boards, `${BoardRoutes.#boards.length} boards`),

		'POST boards': async (request) => {
			const board = (await request.json()) as Omit<Board, 'id'>;

			if (BoardRoutes.#boards.some(({ name }) => name.toLowerCase() === board.name.trim().toLowerCase())) {
				return ApiReplies.json(409, { message: `A board named “${board.name.trim()}” exists` }, 'duplicate name');
			}

			const created = { ...board, name: board.name.trim(), id: BoardRoutes.#boards.length + 1 };

			BoardRoutes.#boards.push(created);

			return ApiReplies.json(201, created, `added #${created.id}`);
		},
	};
}
