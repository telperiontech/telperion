import { ApiRecords } from '../api';
import { ApiReplies, type ApiRoute, type ApiRoutes } from './api-route';
import { LabServiceWorkerScope } from './lab-service-worker-scope';

/** Options of a {@link LabApiServer} */
export interface LabApiServerOptions {
	/**
	 * Folder of the API inside the worker's scope
	 *
	 * @default 'api/'
	 */
	root?: string;

	/**
	 * Milliseconds every answer waits, as a real server's would
	 *
	 * @default 350
	 */
	latency?: number;
}

/**
 * A demo HTTP API inside the lab's Service Worker: answers `<scope><root>…` from its routes (404 for
 * any other path), lets every other request through, and reports each answer to the lab page that
 * sent the request (`LabApi.log$` in `@osw/lab/frame`).
 *
 * @example
 * ```ts
 * // src/lab/server/service-worker.ts
 * new LabApiServer({ ...BookRoutes.routes, ...SessionRoutes.routes }).serve();
 * ```
 */
export class LabApiServer {
	static readonly #notFound: ApiRoute = async () => ApiReplies.json(404, { message: 'Not Found' });

	readonly #routes: ApiRoutes;
	readonly #root: string;
	readonly #latency: number;

	constructor(routes: ApiRoutes, { root = 'api/', latency = 350 }: LabApiServerOptions = {}) {
		this.#routes = routes;
		this.#root = root;
		this.#latency = latency;
	}

	/** Starts answering ({@link LabServiceWorkerScope.serve}) */
	serve(): void {
		LabServiceWorkerScope.serve((request, clientId) =>
			request.url.startsWith(this.#base) ? this.#respond(request, clientId) : undefined,
		);
	}

	get #base(): string {
		return `${LabServiceWorkerScope.scope}${this.#root}`;
	}

	async #respond(request: Request, clientId: string): Promise<Response> {
		const url = new URL(request.url);
		const path = url.pathname.slice(new URL(this.#base).pathname.length);
		const route = this.#routes[`${request.method} ${path}`] ?? LabApiServer.#notFound;
		const [{ response, note }] = await Promise.all([route(request, url), new Promise((resolve) => setTimeout(resolve, this.#latency))]);

		LabServiceWorkerScope.report(clientId, ApiRecords.create({ method: request.method, path: `${path}${url.search}`, status: response.status, note }));

		return response;
	}
}
