import { DemoTokens } from '../demos/demo-tokens';
import type { DemoExchange, DemoRequest, DemoSend, DemoTokenSpec } from '../demos';

/** Sends a demo's request from the lab page, so its Service Worker's Nest app answers it */
export class DemoFetch {
	static send({ demo, request }: DemoSend): Promise<DemoExchange> {
		const started = performance.now();

		return DemoFetch.#init(request)
			.then((init) => fetch(`api/${demo}/${request.path}`, init))
			.then((response) => response.text().then((body) => ({ status: response.status, body, ms: Math.round(performance.now() - started) })));
	}

	/** The request's headers and body: its token signed, its body as JSON (`JSON.stringify` leaves no body as none) */
	static #init({ method, token, headers, body }: DemoRequest): Promise<RequestInit> {
		return DemoFetch.#authorization(token).then((authorization) => ({
			method,
			headers: { 'content-type': 'application/json', ...headers, ...authorization },
			body: JSON.stringify(body),
		}));
	}

	static #authorization(token?: DemoTokenSpec): Promise<Record<string, string>> {
		return token ? DemoTokens.issue(token).then((jwt) => ({ authorization: `Bearer ${jwt}` })) : Promise.resolve({});
	}
}
