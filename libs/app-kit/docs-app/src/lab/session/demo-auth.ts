import { DemoServer, type Grant } from './demo-server';

/** The client side of the renewal: tells a refusal (`null`) from a failure (an error) */
export class DemoAuth {
	static async renew(server: DemoServer, { refreshToken }: Grant): Promise<Grant | null> {
		const response = await server.handle(new Request(`${DemoServer.origin}/auth/renew`, { method: 'POST', body: JSON.stringify({ refreshToken }) }));

		if (response.status === 401) return null;

		if (!response.ok) throw new Error(`Renewal failed: ${response.status}`);

		return response.json();
	}
}
