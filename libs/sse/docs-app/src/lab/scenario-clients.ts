import { SseClient, SseResponseError, type SseConnectOptions, type SseInterceptorFn, type SseMessage } from '@telperion/sse';
import { defer, map, shareReplay, startWith, Subject, switchMap, take, tap, type Observable } from 'rxjs';
import { DemoToken, Scenario, type PostBody, type ScenarioName } from '../scenarios';

/**
 * The client side of every scenario: the `SseClient` and options the docs page shows next to it.
 * Each run builds its own client, so state such as the auth token starts over.
 */
export class ScenarioClients {
	static connect(name: ScenarioName): Observable<SseMessage> {
		return defer(() => {
			const { client, options } = ScenarioClients.#setups[name]();

			return client.connect(new URL(Scenario.path(name), location.href), options);
		});
	}

	/** Gives up on refusals, except those a later attempt may get past */
	static #mayHeal = (statuses: (status: number) => boolean) => (error: unknown) =>
		!(error instanceof SseResponseError) || statuses(error.status);

	static readonly #setups: Record<ScenarioName, () => { client: SseClient; options?: SseConnectOptions }> = {
		ticker: () => ({ client: new SseClient() }),
		resume: () => ({ client: new SseClient() }),
		drop: () => ({ client: new SseClient({ reconnect: { retry: 1000 } }) }),
		retry: () => ({ client: new SseClient() }),
		unavailable: () => ({
			client: new SseClient({ reconnect: { retry: 500, count: 3, when: ScenarioClients.#mayHeal((status) => status >= 500) } }),
		}),
		auth: () => ({
			client: new SseClient({
				interceptors: [ScenarioClients.#auth()],
				reconnect: { retry: 500, count: 3, when: ScenarioClients.#mayHeal((status) => status === 401) },
			}),
		}),
		post: () => ({
			client: new SseClient(),
			options: {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ prompt: 'Why not EventSource?' } satisfies PostBody),
				reconnect: false,
			},
		}),
	};

	/** Sends the current token on every attempt; starts with a stale one, and takes a fresh one after a 401 */
	static #auth(): SseInterceptorFn {
		const refreshes$ = new Subject<void>();
		const token$ = refreshes$.pipe(
			map(() => DemoToken.issue()),
			startWith(DemoToken.stale),
			shareReplay(1),
		);

		return (request, next) =>
			token$.pipe(
				take(1),
				switchMap((token) => next({ ...request, init: { ...request.init, headers: { ...request.init.headers, authorization: `Bearer ${token}` } } })),
				tap({ error: (error) => error instanceof SseResponseError && error.status === 401 && refreshes$.next() }),
			);
	}
}
