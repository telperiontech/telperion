import { ApiReplies, type ApiReply, type ApiRoutes } from '@osw/lab/server';
import { CONTENT_TYPE } from '@telperion/node-utils/promtext/content-type';
import { family } from '@telperion/node-utils/promtext/family';
import { histogram } from '@telperion/node-utils/promtext/histogram';

/** The numbers a relay keeps, e.g. in a reducer's state; the demo's are fixed */
interface RelayState {
	sockets: number;
	closes: Record<string, number>;
}

/** The metrics guide's demo: a `/metrics` endpoint rendering a relay's state, and one with a label name Prometheus would refuse */
export class MetricsDemo {
	static readonly #state: RelayState = { sockets: 42, closes: { '1000': 120, '4001': 3 } };

	static readonly routes: ApiRoutes = {
		'GET metrics': () =>
			MetricsDemo.#exposition(() =>
				[
					family({ name: 'relay_sockets', type: 'gauge', help: 'Sockets in rooms.', samples: [{ value: MetricsDemo.#state.sockets }] }),
					family({
						name: 'relay_closes_total',
						type: 'counter',
						help: 'Sockets closed, by close code.',
						samples: Object.entries(MetricsDemo.#state.closes).map(([code, value]) => ({ labels: { code }, value })),
					}),
					histogram({
						name: 'relay_frame_bytes',
						help: 'Size of received frames.',
						series: [{ buckets: [[256, 120], [1024, 180]], sum: 61_440, count: 183 }],
					}),
				].join(''),
			),
		'GET metrics/invalid': () =>
			MetricsDemo.#exposition(() =>
				family({ name: 'relay_closes_total', type: 'counter', help: 'Sockets closed.', samples: [{ labels: { 'close-code': '1000' }, value: 120 }] }),
			),
	};

	/** The exposition text, or the `PromtextNameError` rendering it threw */
	static #exposition(render: () => string): Promise<ApiReply> {
		return Promise.resolve()
			.then(render)
			.then(
				(text) => ({ response: new Response(text, { headers: { 'content-type': CONTENT_TYPE } }) }),
				(error: Error) => ApiReplies.json(500, { error: error.name, message: error.message }),
			);
	}
}
