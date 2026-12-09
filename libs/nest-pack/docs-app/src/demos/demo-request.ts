/** The live demos: each is a Nest app of its own in the lab's Service Worker, under `api/<name>/` */
export type DemoName = 'jwt-auth' | 'bearer-token' | 'claim-binding' | 'access' | 'dtos';

/** A token the lab frame signs for a request, standing in for an identity provider */
export interface DemoTokenSpec {
	/** The payload, e.g. `{ sub: 'ada' }` */
	claims: Record<string, unknown>;
	/** Seconds until the token expires; negative for one that has already expired */
	ttl: number;
}

/** One request of a demo, as the docs page lists it and the lab frame sends it */
export interface DemoRequest {
	method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	/** Path inside the demo's app, e.g. `huddles` */
	path: string;
	/** Sent as `Authorization: Bearer <token>` */
	token?: DemoTokenSpec;
	headers?: Record<string, string>;
	/** Sent as JSON */
	body?: unknown;
}

/** What the docs page asks the lab frame to send */
export interface DemoSend {
	demo: DemoName;
	request: DemoRequest;
}

/** The Nest app's answer to a {@link DemoSend} */
export interface DemoExchange {
	status: number;
	/** The response body as sent */
	body: string;
	/** Milliseconds from sending the request until the body was read */
	ms: number;
}
