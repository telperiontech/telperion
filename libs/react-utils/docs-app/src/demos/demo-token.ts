/**
 * The bearer tokens of the auth demo: `demo.<expiry in epoch ms>`. Stateless, so the Service Worker
 * can check them even after the browser restarted it.
 */
export class DemoToken {
	/** How long an issued token is valid */
	static readonly lifetime = 10_000;
	/** A token that expired long ago: the demo starts with it */
	static readonly stale = 'demo.0';

	static issue(): string {
		return `demo.${Date.now() + DemoToken.lifetime}`;
	}

	/** Milliseconds left of the token in an `Authorization: Bearer …` header; 0 when expired or missing */
	static remaining(authorization: string | null): number {
		const expiry = Number(/^Bearer demo\.(\d+)$/.exec(authorization ?? '')?.[1] ?? 0);

		return Math.max(0, expiry - Date.now());
	}
}
