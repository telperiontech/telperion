import { EventStreamFormatter } from '@telperion/sse/server';
import { concat, concatMap, interval, map, of, take, takeUntil, throwError, timer } from 'rxjs';
import { DemoToken } from './demo-token';
import type { ServerAttempt, ServerReply, ServerScript } from './server-script';

/** The demo scenarios: each is an event stream the Service Worker serves at `events/<name>` */
export type ScenarioName = 'ticker' | 'resume' | 'drop' | 'retry' | 'unavailable' | 'auth' | 'post';

/** The body the `post` scenario sends */
export interface PostBody {
	prompt: string;
}

/** The demo server's side of every scenario: how it answers each connection attempt */
export class Scenario {
	static readonly names: readonly ScenarioName[] = ['ticker', 'resume', 'drop', 'retry', 'unavailable', 'auth', 'post'];

	/** The URL of a scenario's stream, relative to the lab page (and inside the Service Worker's scope) */
	static path(name: ScenarioName): string {
		return `events/${name}`;
	}

	/** The scenario a request URL belongs to, if any */
	static fromUrl(url: URL, scope: string): ScenarioName | undefined {
		const name = url.href.startsWith(`${scope}events/`) ? url.href.slice(`${scope}events/`.length) : '';

		return Scenario.names.find((known) => known === name);
	}

	static reply(name: ScenarioName, attempt: ServerAttempt): ServerReply {
		return Scenario.#scripts[name](attempt);
	}

	static readonly #tick = 700;

	/** The next event ID after the attempt's `Last-Event-ID` */
	static #first({ lastEventId }: ServerAttempt): number {
		return Number(lastEventId ?? 0) + 1;
	}

	/** `count` events, one per tick, numbered from the attempt's next ID */
	static #events(attempt: ServerAttempt, count: number, data = (id: number) => `tick ${id}`) {
		const first = Scenario.#first(attempt);

		return interval(Scenario.#tick).pipe(
			take(count),
			map((index) => EventStreamFormatter.event({ id: first + index, data: data(first + index) })),
		);
	}

	static readonly #scripts: Record<ScenarioName, ServerScript> = {
		// Keeps the connection open and sends an event per tick
		ticker: (attempt) => ({ body: Scenario.#events(attempt, Infinity) }),

		// Sends three events, then ends the connection; the client comes back with Last-Event-ID
		resume: (attempt) => ({
			body: concat(of(EventStreamFormatter.retry(1500)), Scenario.#events(attempt, 3)),
		}),

		// Sends two events and half of a third, then the connection breaks
		drop: (attempt) => ({
			body: concat(
				Scenario.#events(attempt, 2),
				timer(Scenario.#tick).pipe(map(() => `id: ${Scenario.#first(attempt) + 2}\ndata: half an ev`)),
				timer(Scenario.#tick).pipe(concatMap(() => throwError(() => new Error('Connection lost')))),
			),
		}),

		// Changes the reconnection time on every connection, then sends two events and ends it
		retry: (attempt) => ({
			body: concat(
				of(EventStreamFormatter.retry((Scenario.#first(attempt) - 1) % 4 ? 3000 : 500)),
				Scenario.#events(attempt, 2),
			),
		}),

		// Every attempt is refused
		unavailable: () => ({ status: 503, reason: 'Service Unavailable' }),

		// Streams while the bearer token is valid, then ends the connection; refuses expired tokens
		auth: (attempt) =>
			DemoToken.remaining(attempt.authorization)
				? { body: Scenario.#events(attempt, Infinity).pipe(takeUntil(timer(DemoToken.remaining(attempt.authorization)))) }
				: { status: 401, reason: 'Unauthorized' },

		// Answers a POSTed prompt word by word, as a text generation API would, then ends
		post: ({ method, body }) =>
			method === 'POST'
				? {
						body: concat(
							Scenario.#answer(JSON.parse(body || '{}') as Partial<PostBody>),
							of(EventStreamFormatter.event({ type: 'done', data: '[DONE]' })),
						),
					}
				: { status: 405, reason: 'Method Not Allowed' },
	};

	static #answer({ prompt = '' }: Partial<PostBody>) {
		const words = `You asked: “${prompt}”. Event streams send each word as soon as it is ready.`.split(' ');

		return interval(Scenario.#tick / 3).pipe(
			take(words.length),
			map((index) => EventStreamFormatter.event({ type: 'token', data: words[index] })),
		);
	}
}
