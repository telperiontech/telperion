import { ApiReplies, type ApiRoute, type ApiRoutes } from '@osw/lab/server';

/**
 * The http demo's session: resources that need the current access token, a refresh that issues the
 * next one, and a button's worth of server-side expiry.
 */
export class SessionRoutes {
	/** The one token the server accepts; none until the first refresh */
	static #valid: string | null = null;
	static #issued = 0;

	/** Answers with `body` to a request bearing the current token, 401 to any other */
	static #guarded(body: unknown): ApiRoute {
		return async (request) => {
			const presented = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? null;

			return presented !== null && presented === SessionRoutes.#valid
				? ApiReplies.json(200, body, `token ${presented}`)
				: ApiReplies.json(401, { message: 'Unauthorized' }, `refused ${presented ?? 'no token'}`);
		};
	}

	static readonly routes: ApiRoutes = {
		'GET profile': SessionRoutes.#guarded({ name: 'Ada Lovelace', role: 'Owner' }),
		'GET projects': SessionRoutes.#guarded(['Analytical Engine', 'Notes on Menabrea']),
		'GET invoices': SessionRoutes.#guarded(['INV-1843', 'INV-1852']),

		'POST auth/refresh': async () => {
			SessionRoutes.#valid = `token-${++SessionRoutes.#issued}`;

			return ApiReplies.json(200, { token: SessionRoutes.#valid }, `issued ${SessionRoutes.#valid}`);
		},

		'POST auth/expire': async () => {
			SessionRoutes.#valid = null;

			return ApiReplies.json(200, { expired: true }, 'every token expired');
		},
	};
}
