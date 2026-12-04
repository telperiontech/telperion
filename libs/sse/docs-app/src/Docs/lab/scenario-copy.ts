import type { ScenarioName } from '../../scenarios';

/** What the docs page says about a scenario: what the server does, and the client code the lab runs */
export interface ScenarioCopy {
	title: string;
	server: string;
	client: string;
}

export const SCENARIO_COPY: Record<ScenarioName, ScenarioCopy> = {
	ticker: {
		title: 'An open stream',
		server: 'Keeps the connection open and sends an event every 700 ms. Use “Drop connection” to break it.',
		client: `new SseClient().connect('events/ticker')`,
	},
	resume: {
		title: 'Resume with Last-Event-ID',
		server: 'Sets retry: 1500, sends three events, then ends the response. It continues after the Last-Event-ID it receives.',
		client: `new SseClient().connect('events/resume')`,
	},
	drop: {
		title: 'A broken connection',
		server: 'Sends two events and half of a third, then the connection breaks. The half event is dropped.',
		client: `new SseClient({ reconnect: { retry: 1000 } })
  .connect('events/drop')`,
	},
	retry: {
		title: 'The retry field',
		server: 'Sends retry: 500 or retry: 3000 in turn, then two events, then ends the response.',
		client: `new SseClient().connect('events/retry')`,
	},
	unavailable: {
		title: 'Backoff on 503',
		server: 'Refuses every attempt with 503 Service Unavailable.',
		client: `new SseClient({
  reconnect: {
    retry: 500,
    count: 3,
    when: error => !(error instanceof SseResponseError) || error.status >= 500,
  },
}).connect('events/unavailable')`,
	},
	auth: {
		title: 'A fresh token on every attempt',
		server: 'Refuses expired bearer tokens with 401, and ends the response when the token expires (after 4 s).',
		client: `new SseClient({
  interceptors: [auth], // sends token$'s token; a 401 refreshes it
  reconnect: {
    retry: 500,
    count: 3,
    when: error => !(error instanceof SseResponseError) || error.status === 401,
  },
}).connect('events/auth')`,
	},
	post: {
		title: 'POST a body',
		server: 'Answers a POSTed prompt word by word as token events, then a done event, then ends the response.',
		client: `new SseClient().connect('events/post', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ prompt: 'Why not EventSource?' }),
  reconnect: false,
})`,
	},
};
