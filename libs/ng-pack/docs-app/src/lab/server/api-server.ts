import { LabServiceWorkerScope } from '@osw/lab/server';
import { ApiRecords } from '../../demos';
import { ApiReplies, type ApiRoute } from './api-route';
import { BoardRoutes } from './board-routes';
import { BookRoutes } from './book-routes';
import { SessionRoutes } from './session-routes';
import { TickRoutes } from './tick-routes';

/**
 * The demos' HTTP API, inside the lab's Service Worker. Every answer comes after a short latency, as
 * a real server's would, and is reported to the lab page that sent the request.
 */
export class ApiServer {
	static readonly #root = 'api/';
	static readonly #latency = 350;

	static readonly #routes: Record<string, ApiRoute> = {
		...BookRoutes.routes,
		...SessionRoutes.routes,
		...TickRoutes.routes,
		...BoardRoutes.routes,
	};

	static readonly #notFound: ApiRoute = async () => ApiReplies.json(404, { message: 'Not Found' });

	static handles(url: URL, scope: string): boolean {
		return url.href.startsWith(`${scope}${ApiServer.#root}`);
	}

	static async respond(request: Request, scope: string, clientId: string): Promise<Response> {
		const url = new URL(request.url);
		const path = url.pathname.slice(new URL(`${scope}${ApiServer.#root}`).pathname.length);
		const route = ApiServer.#routes[`${request.method} ${path}`] ?? ApiServer.#notFound;
		const [{ response, note }] = await Promise.all([route(request, url), new Promise((resolve) => setTimeout(resolve, ApiServer.#latency))]);

		LabServiceWorkerScope.report(clientId, ApiRecords.create({ method: request.method, path: `${path}${url.search}`, status: response.status, note }));

		return response;
	}
}
