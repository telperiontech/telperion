import { EventStreamResponse } from '@telperion/sse/server';
import {
	dematerialize,
	filter,
	fromEvent,
	map,
	materialize,
	merge,
	take,
	takeWhile,
	tap,
	type Observable,
	type ObservableNotification,
} from 'rxjs';
import { LabRecords, Scenario, type LabRecord, type ScenarioName, type ServerAttempt } from '../../scenarios';

declare const self: ServiceWorkerGlobalScope;

/**
 * The demo's event stream server, inside the lab's Service Worker: answers the lab's requests to
 * `events/<scenario>` with the scenario's script, and reports what it does to the lab page.
 */
export class EventStreamServer {
	/** The message the lab page posts to break its open connections */
	static readonly drop = 'drop';

	static async respond(name: ScenarioName, request: Request, clientId: string): Promise<Response> {
		const report = (record: LabRecord) => void self.clients.get(clientId).then((client) => client?.postMessage(record));
		const attempt: ServerAttempt = {
			method: request.method,
			lastEventId: request.headers.get('last-event-id'),
			authorization: request.headers.get('authorization'),
			body: await request.text(),
		};

		report(LabRecords.create('server', 'request', `${attempt.method} ${Scenario.path(name)}`, EventStreamServer.#headers(attempt)));

		const reply = Scenario.reply(name, attempt);

		if ('status' in reply) {
			report(LabRecords.create('server', 'refused', `${reply.status} ${reply.reason}`));

			return Response.json({ error: reply.reason }, { status: reply.status, statusText: reply.reason });
		}

		const body$ = EventStreamServer.#droppable(reply.body, clientId).pipe(
			tap({
				next: (chunk) => report(LabRecords.create('server', 'bytes', `${new TextEncoder().encode(chunk).length} bytes`, chunk)),
				complete: () => report(LabRecords.create('server', 'closed', 'Server ended the response')),
				error: (error: Error) => report(LabRecords.create('server', 'broke', 'Connection broke', error.message)),
				unsubscribe: () => report(LabRecords.create('server', 'aborted', 'Client aborted the request')),
			}),
		);

		return EventStreamResponse.from(body$);
	}

	/** The body, broken off with a network error once the lab page posts {@link EventStreamServer.drop} */
	static #droppable(body$: Observable<string>, clientId: string): Observable<string> {
		const drops$ = fromEvent<ExtendableMessageEvent>(self, 'message').pipe(
			filter((event) => event.data === EventStreamServer.drop && (event.source as Client | null)?.id === clientId),
			take(1),
			map((): ObservableNotification<string> => ({ kind: 'E', error: new Error('Dropped by the demo') })),
		);

		return merge(body$.pipe(materialize()), drops$).pipe(
			takeWhile((notification) => notification.kind === 'N', true),
			dematerialize(),
		);
	}

	static #headers({ lastEventId, authorization }: ServerAttempt): string | undefined {
		const headers = [
			...(lastEventId === null ? [] : [`Last-Event-ID: ${lastEventId}`]),
			...(authorization === null ? [] : [`Authorization: ${authorization}`]),
		];

		return headers.length ? headers.join('\n') : undefined;
	}
}
