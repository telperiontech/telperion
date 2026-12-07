import { filter, fromEvent, map, type Observable } from 'rxjs';

declare const self: ServiceWorkerGlobalScope;

/** Answers a request inside the lab's scope, or lets it through (`undefined`) */
export type LabFetchHandler = (request: Request, clientId: string) => Promise<Response> | undefined;

/**
 * Inside the lab's Service Worker, a stand-in server so the demos run on a static site: its scope
 * is the lab folder, and it talks to the lab page that sent a request (`LabServiceWorker` in
 * `@osw/lab/frame`).
 */
export class LabServiceWorkerScope {
	/** The worker's scope URL, e.g. `https://…/lab/` */
	static get scope(): string {
		return self.registration.scope;
	}

	/**
	 * Answers requests with `respond`. Takes over right away (`skipWaiting`, `clients.claim`), so the
	 * lab page's first demo needs no reload.
	 */
	static serve(respond: LabFetchHandler): void {
		self.addEventListener('install', () => void self.skipWaiting());
		self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
		self.addEventListener('fetch', (event) => {
			const response = respond(event.request, event.clientId);

			if (response) event.respondWith(response);
		});
	}

	/** Reports to the lab page that sent a request (its `reports$`) */
	static report(clientId: string, report: unknown): void {
		void self.clients.get(clientId).then((client) => client?.postMessage(report));
	}

	/** What the lab page `clientId` posts to the worker (its `post`) */
	static messages$(clientId: string): Observable<unknown> {
		return fromEvent<ExtendableMessageEvent>(self, 'message').pipe(
			filter((event) => (event.source as Client | null)?.id === clientId),
			map((event) => event.data),
		);
	}
}
