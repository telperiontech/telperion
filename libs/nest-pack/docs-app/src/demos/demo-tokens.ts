import { jwtVerify, SignJWT } from 'jose';
import type { DemoTokenSpec } from './demo-request';

/**
 * The demos' tokens (HS256, signed with `jose`): the lab frame issues them, the Nest apps verify them.
 * The key is a constant on purpose: the "server" runs in the reader's own browser.
 */
export class DemoTokens {
	static readonly #key = new TextEncoder().encode('telperion-nest-pack-lab-demo-key');

	static issue({ claims, ttl }: DemoTokenSpec): Promise<string> {
		return new SignJWT(claims)
			.setProtectedHeader({ alg: 'HS256' })
			.setIssuedAt()
			.setExpirationTime(Math.floor(Date.now() / 1000) + ttl)
			.sign(DemoTokens.#key);
	}

	/** The `Authorization` header a request with `token` carries; none without one */
	static authorization(token?: DemoTokenSpec): Promise<Record<string, string>> {
		return token ? DemoTokens.issue(token).then((jwt) => ({ authorization: `Bearer ${jwt}` })) : Promise.resolve({});
	}

	/** The payload of a valid token; rejects with jose's errors (`ERR_JWT_EXPIRED` for an expired one) */
	static verify<Payload extends object>(token: string): Promise<Payload> {
		return jwtVerify<Payload>(token, DemoTokens.#key).then(({ payload }) => payload);
	}
}
