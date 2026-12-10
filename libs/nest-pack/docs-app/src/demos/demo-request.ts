import type { FetchDemoRequest } from '@osw/lab';

/** The live demos: each is a Nest app of its own in the lab's Service Worker, under `api/<name>/` */
export type DemoName = 'jwt-auth' | 'bearer-token' | 'claim-binding' | 'access' | 'dtos' | 'sign-in';

/** A token the lab frame signs for a request, standing in for an identity provider */
export interface DemoTokenSpec {
	/** The payload, e.g. `{ sub: 'ada' }` */
	claims: Record<string, unknown>;
	/** Seconds until the token expires; negative for one that has already expired */
	ttl: number;
}

/** One request of a demo: a {@link FetchDemoRequest} that may carry a token */
export interface DemoRequest extends FetchDemoRequest {
	/** Sent as `Authorization: Bearer <token>` */
	token?: DemoTokenSpec;
}
