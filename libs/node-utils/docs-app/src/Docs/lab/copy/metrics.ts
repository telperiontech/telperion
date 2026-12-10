import type { FetchDemoCopy } from '@osw/lab/page';

export const METRICS_COPY: FetchDemoCopy = {
	title: 'A /metrics endpoint without a client library',
	code: `const state = { sockets: 42, closes: { '1000': 120, '4001': 3 } };

// GET metrics, answered with Content-Type: CONTENT_TYPE
[
  family({ name: 'relay_sockets', type: 'gauge', help: 'Sockets in rooms.', samples: [{ value: state.sockets }] }),
  family({
    name: 'relay_closes_total',
    type: 'counter',
    help: 'Sockets closed, by close code.',
    samples: Object.entries(state.closes).map(([code, value]) => ({ labels: { code }, value })),
  }),
  histogram({ name: 'relay_frame_bytes', help: 'Size of received frames.', series: [{ buckets: [[256, 120], [1024, 180]], sum: 61_440, count: 183 }] }),
].join('');

// GET metrics/invalid: a label name Prometheus would refuse
family({ name: 'relay_closes_total', type: 'counter', help: 'Sockets closed.', samples: [{ labels: { 'close-code': '1000' }, value: 120 }] });`,
	cases: [
		{ label: 'The exposition', detail: 'two families and a histogram', request: { method: 'GET', path: 'metrics' } },
		{ label: 'An invalid label name', detail: 'close-code: PromtextNameError, before Prometheus sees it', request: { method: 'GET', path: 'metrics/invalid' } },
	],
};
