import { LabServiceWorker } from '@osw/lab/frame';
import type { Observable } from 'rxjs';
import type { LabRecord } from '../scenarios';

/** The lab's Service Worker, the event stream server, seen from the lab page */
export class LabServer {
	static readonly #worker = new LabServiceWorker<LabRecord>(() =>
		navigator.serviceWorker.register(new URL('./server/service-worker.ts', import.meta.url), { scope: './' }),
	);

	/** The worker controlling this page, once there is one */
	static readonly ready$: Observable<ServiceWorker> = LabServer.#worker.ready$;

	/** What the server reports about this page's requests */
	static readonly records$: Observable<LabRecord> = LabServer.#worker.reports$;

	/** Breaks this page's open connections, as a network failure would */
	static drop(): Observable<void> {
		return LabServer.#worker.post('drop');
	}
}
