/**
 * The bearer tokens of the auth scenario: `demo.<expiry>`, where expiry is epoch milliseconds.
 * The lab issues them, the demo server checks them; nothing here is a secret.
 */
export class DemoToken {
	/** How long an issued token is valid */
	static readonly lifetime = 4000;

	/** A token that expired long ago, as a stale one from a cache would be */
	static readonly stale = 'demo.0';

	static issue(): string {
		return `demo.${Date.now() + DemoToken.lifetime}`;
	}

	/** Milliseconds the token in an `Authorization` header is still valid for; 0 when missing or expired */
	static remaining(authorization: string | null): number {
		const expiry = Number(authorization?.match(/^Bearer demo\.(\d+)$/)?.[1] ?? 0);

		return Math.max(0, expiry - Date.now());
	}
}
