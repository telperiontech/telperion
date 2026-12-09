import { LabServiceWorker } from '@osw/lab/frame';
import type { Observable } from 'rxjs';

/** The lab's Service Worker, the demos' Nest apps, seen from the lab page */
export class LabServer {
	static readonly #worker = new LabServiceWorker(() =>
		navigator.serviceWorker.register(new URL('./server/service-worker.ts', import.meta.url), { scope: './' }),
	);

	/** The worker controlling this page, once there is one: only then do the page's requests reach it */
	static readonly ready$: Observable<ServiceWorker> = LabServer.#worker.ready$;
}
