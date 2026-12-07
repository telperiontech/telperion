import { defer, filter, fromEvent, map, merge, of, shareReplay, switchMap, take, type Observable } from 'rxjs';

/**
 * The lab's Service Worker, seen from the lab page: registers it, says when it controls the page
 * (only then do the page's requests reach it), and relays what it reports.
 *
 * `register` stays in the remote, written out as
 * `() => navigator.serviceWorker.register(new URL('./server/service-worker.ts', import.meta.url), { scope: './' })`:
 * webpack only builds the worker's own bundle from that exact call. Nothing is registered until
 * {@link LabServiceWorker.ready$} is read.
 */
export class LabServiceWorker<Report = unknown> {
	/** The worker controlling this page, once there is one */
	readonly ready$: Observable<ServiceWorker>;

	/** What the worker reports to this page (`LabServiceWorkerScope.report` in `@osw/lab/server`) */
	readonly reports$: Observable<Report> = fromEvent<MessageEvent<Report>>(navigator.serviceWorker, 'message').pipe(
		map((event) => event.data),
	);

	constructor(register: () => Promise<ServiceWorkerRegistration>) {
		this.ready$ = defer(register).pipe(
			switchMap(() =>
				merge(of(null), fromEvent(navigator.serviceWorker, 'controllerchange')).pipe(
					map(() => navigator.serviceWorker.controller),
					filter((controller): controller is ServiceWorker => controller !== null),
					take(1),
				),
			),
			shareReplay(1),
		);
	}

	/** Posts `message` to the worker once it controls the page (`LabServiceWorkerScope.messages$`) */
	post(message: unknown): Observable<void> {
		return this.ready$.pipe(
			take(1),
			map((controller) => controller.postMessage(message)),
		);
	}
}
