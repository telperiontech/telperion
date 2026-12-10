import { Listen } from '@telperion/messenger';
import type { UpcomingMessage } from '@telperion/messenger/iframe';
import { switchMap, take, type Observable } from 'rxjs';
import type { FetchDemoExchange, FetchDemoRequest, FetchDemoSend } from '../fetch-demo';
import { LabHost } from './lab-host';

/** Options of a {@link FetchDemoHost} */
export interface FetchDemoHostOptions<R extends FetchDemoRequest> {
	/** Headers a request gets on top of its own, e.g. a token the frame signs for it; none by default */
	headers?: (request: R) => Promise<Record<string, string>>;
}

/**
 * The lab frame's end of request demos (`FetchDemo` of `@osw/lab/page`): sends a demo's request to
 * `api/<demo>/<path>` once the lab's Service Worker controls the frame (`ready$`, e.g.
 * `LabServiceWorker.ready$`), so its `LabFetchServer` app answers it.
 *
 * @example
 * ```ts
 * // src/lab/bootstrap.ts
 * new FetchDemoHost(LAB_CHANNEL, LabServer.ready$);
 * ```
 */
export class FetchDemoHost<R extends FetchDemoRequest = FetchDemoRequest> extends LabHost {
	static readonly #noHeaders = () => Promise.resolve({});

	readonly #ready$: Observable<unknown>;
	readonly #headers: (request: R) => Promise<Record<string, string>>;

	constructor(channel: string, ready$: Observable<unknown>, { headers = FetchDemoHost.#noHeaders }: FetchDemoHostOptions<R> = {}) {
		super(channel);
		this.#ready$ = ready$;
		this.#headers = headers;
	}

	@Listen('send')
	send({ data }: UpcomingMessage<FetchDemoSend<R>>) {
		return this.#ready$.pipe(
			take(1),
			switchMap(() => this.#fetch(data)),
		);
	}

	#fetch({ demo, request }: FetchDemoSend<R>): Promise<FetchDemoExchange> {
		const started = performance.now();

		return this.#headers(request)
			.then((headers) =>
				fetch(`api/${demo}/${request.path}`, {
					method: request.method,
					headers: { 'content-type': 'application/json', ...request.headers, ...headers },
					// `JSON.stringify` leaves no body as none
					body: JSON.stringify(request.body),
				}),
			)
			.then((response) => response.text().then((body) => ({ status: response.status, body, ms: Math.round(performance.now() - started) })));
	}
}
