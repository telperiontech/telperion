/**
 * A request demo: the docs page lists requests, the lab frame sends them to the demo's app in the
 * lab's Service Worker (`LabFetchServer` of `@osw/lab/server`, under `api/<demo>/`), and the page
 * shows each answer. React-free and DOM-free: every end imports these.
 */

/** One request of a demo, as the docs page lists it and the lab frame sends it */
export interface FetchDemoRequest {
	method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	/** Path inside the demo's app, e.g. `metrics` */
	path: string;
	headers?: Record<string, string>;
	/** Sent as JSON */
	body?: unknown;
}

/** What the docs page asks the lab frame to send */
export interface FetchDemoSend<R extends FetchDemoRequest = FetchDemoRequest> {
	/** The demo's folder of the lab's `LabFetchServer` */
	demo: string;
	request: R;
}

/** The demo app's answer to a {@link FetchDemoSend} */
export interface FetchDemoExchange {
	status: number;
	/** The response body as sent */
	body: string;
	/** Milliseconds from sending the request until the body was read */
	ms: number;
}
