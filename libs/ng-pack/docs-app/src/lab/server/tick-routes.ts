import { EventStreamResponse, type OutgoingEventStreamItem } from '@telperion/sse/server';
import { concat, interval, map, of, take } from 'rxjs';
import type { ApiRoutes } from '@osw/lab/server';

/**
 * The SSE demo's event stream: a few numbered ticks per connection, then the server ends it. The
 * client reconnects with `Last-Event-ID`, and the next connection goes on after that tick.
 */
export class TickRoutes {
	static readonly #perConnection = 4;
	static readonly #every = 700;
	static readonly #retry = 1500;

	static readonly routes: ApiRoutes = {
		'GET ticks': async (request) => {
			const last = Number(request.headers.get('last-event-id') ?? 0);
			const items = concat(
				of<OutgoingEventStreamItem>({ type: 'retry', retry: TickRoutes.#retry }),
				interval(TickRoutes.#every).pipe(
					take(TickRoutes.#perConnection),
					map((index): OutgoingEventStreamItem => ({ type: 'event', event: { id: last + index + 1, data: new Date().toLocaleTimeString('en-GB') } })),
				),
			);

			return { response: EventStreamResponse.from(items), note: last ? `resumed after #${last}` : 'new stream' };
		},
	};
}
