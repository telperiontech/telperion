import { catchError, defer, firstValueFrom, of, shareReplay, type Observable } from 'rxjs';
import { ApiReplies, type ApiRoute, type ApiRoutes } from './api-route';
import { LabServiceWorkerScope } from './lab-service-worker-scope';

/** An app on a fetch runtime: answers web requests, e.g. `NestFetch.create` of `@telperion/nest-pack/fetch` */
export interface LabFetchApp {
	handle(request: Request): Promise<Response>;
}

/** Starts an app whose routes are all under `prefix`, the path of its folder, e.g. `/lab/api/jwt-auth` */
export type LabFetchAppStart = (prefix: string) => Promise<LabFetchApp>;

/** Options of a {@link LabFetchServer} */
export interface LabFetchServerOptions {
	/**
	 * Folder of the apps inside the worker's scope
	 *
	 * @default 'api/'
	 */
	root?: string;
}

/**
 * Real server apps inside the lab's Service Worker, one folder each: answers `<scope><root><name>/…`
 * with the app `name`, started on its first request, so a demo pays only for its own app. Answers 404
 * for any other folder under the root and lets every other request through.
 *
 * @example
 * ```ts
 * // src/lab/server/service-worker.ts
 * import 'reflect-metadata';
 *
 * new LabFetchServer({
 *   'jwt-auth': (globalPrefix) => NestFetch.create(JwtAuthDemo, { globalPrefix }),
 * }).serve();
 * ```
 */
export class LabFetchServer {
	/** The app of a folder no app is named after */
	static readonly #notFound$ = of(LabFetchServer.#answering(404, 'Not Found'));

	readonly #root: string;
	readonly #apps: Readonly<Record<string, Observable<LabFetchApp>>>;

	constructor(apps: Readonly<Record<string, LabFetchAppStart>>, { root = 'api/' }: LabFetchServerOptions = {}) {
		this.#root = root;
		// Started once, on first use; a failed start is tried again on the next request
		this.#apps = Object.fromEntries(
			Object.entries(apps).map(([name, start]) => [name, defer(() => start(new URL(`${this.#base}${name}`).pathname)).pipe(shareReplay(1))]),
		);
	}

	/** Starts answering ({@link LabServiceWorkerScope.serve}) */
	serve(): void {
		LabServiceWorkerScope.serve((request) => (request.url.startsWith(this.#base) ? this.#respond(request) : undefined));
	}

	get #base(): string {
		return `${LabServiceWorkerScope.scope}${this.#root}`;
	}

	#respond(request: Request): Promise<Response> {
		const [name] = request.url.slice(this.#base.length).split(/[/?#]/);
		const app$ = (this.#apps[name] ?? LabFetchServer.#notFound$).pipe(
			catchError((error: Error) => of(LabFetchServer.#answering(500, `The demo app did not start: ${error.message}`))),
		);

		return firstValueFrom(app$).then((app) => app.handle(request));
	}

	/**
	 * An app answered by `routes` (`<METHOD> <path>` below its folder, 404 for any other), for demos
	 * of plain functions that need no server framework
	 *
	 * @example
	 * ```ts
	 * new LabFetchServer({
	 *   metrics: LabFetchServer.routes({ 'GET metrics': async () => ({ response: new Response(render()) }) }),
	 * }).serve();
	 * ```
	 */
	static routes(routes: ApiRoutes): LabFetchAppStart {
		return async (prefix) => ({
			handle: (request) => {
				const url = new URL(request.url);
				const route = routes[`${request.method} ${url.pathname.slice(`${prefix}/`.length)}`] ?? LabFetchServer.#notFoundRoute;

				return route(request, url).then(({ response }) => response);
			},
		});
	}

	static readonly #notFoundRoute: ApiRoute = async () => ApiReplies.json(404, { message: 'Not Found' });

	/** An app that answers every request with `status` and `message` */
	static #answering(status: number, message: string): LabFetchApp {
		return { handle: async () => ApiReplies.json(status, { message }).response };
	}
}
