import { defer, filter, fromEvent, map, merge, of, shareReplay, switchMap, take, type Observable } from 'rxjs';
import type { LabRecord } from '../scenarios';

/**
 * The lab's Service Worker, seen from the lab page: registers it, says when it controls the page
 * (only then do the page's requests reach it), and relays what it reports.
 */
export class LabServer {
	/** The worker controlling this page, once there is one */
	static readonly ready$: Observable<ServiceWorker> = defer(() =>
		navigator.serviceWorker.register(new URL('./server/service-worker.ts', import.meta.url), { scope: './' }),
	).pipe(
		switchMap(() =>
			merge(of(null), fromEvent(navigator.serviceWorker, 'controllerchange')).pipe(
				map(() => navigator.serviceWorker.controller),
				filter((controller): controller is ServiceWorker => controller !== null),
				take(1),
			),
		),
		shareReplay(1),
	);

	/** What the server reports about this page's requests */
	static readonly records$: Observable<LabRecord> = fromEvent<MessageEvent<LabRecord>>(navigator.serviceWorker, 'message').pipe(
		map((event) => event.data),
	);

	/** Breaks this page's open connections, as a network failure would */
	static drop(): Observable<void> {
		return LabServer.ready$.pipe(
			take(1),
			map((controller) => controller.postMessage('drop')),
		);
	}
}
