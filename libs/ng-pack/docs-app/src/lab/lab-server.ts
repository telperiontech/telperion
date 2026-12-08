import { LabServiceWorker } from '@osw/lab/frame';
import { catchError, map, of, scan, shareReplay, startWith, type Observable } from 'rxjs';
import type { ApiRecord } from '../demos';

/** Whether the lab's API is up (the demos render once it is), and what the frame says until then */
export interface LabServerState {
	ready: boolean;
	text: string;
}

/** The lab's Service Worker, the demos' API, seen from the lab page */
export class LabServer {
	/** How many records the server log keeps */
	static readonly #logLimit = 8;

	/**
	 * Angular's builder does not bundle Service Workers: `build/lab-server` builds it apart and it is
	 * copied next to this page, whose folder is its scope
	 */
	static readonly #worker = new LabServiceWorker<ApiRecord>(() => navigator.serviceWorker.register('service-worker.js', { scope: './' }));

	/** The state of the API, from registration until the worker controls this page */
	static readonly starting: LabServerState = { ready: false, text: 'Starting the demo API…' };

	static readonly state$: Observable<LabServerState> = LabServer.#worker.ready$.pipe(
		map((): LabServerState => ({ ready: true, text: '' })),
		catchError((error: Error) => of<LabServerState>({ ready: false, text: `The demo API did not start: ${error.message}` })),
		startWith(LabServer.starting),
		shareReplay(1),
	);

	/** The latest requests the API answered for this page, newest first */
	static readonly log$: Observable<readonly ApiRecord[]> = LabServer.#worker.reports$.pipe(
		scan((log, record) => [record, ...log].slice(0, LabServer.#logLimit), [] as readonly ApiRecord[]),
		startWith([] as readonly ApiRecord[]),
		shareReplay(1),
	);
}
