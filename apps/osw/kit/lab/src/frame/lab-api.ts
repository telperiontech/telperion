import { catchError, map, of, scan, shareReplay, startWith, type Observable } from 'rxjs';
import type { ApiRecord } from '../api';
import { LabServiceWorker } from './lab-service-worker';

/** Whether a lab's API is up (its demos render once it is), and what the frame says until then */
export interface LabApiState {
	ready: boolean;
	text: string;
}

/**
 * A lab's demo API (`LabApiServer` of `@osw/lab/server`), seen from the lab page: whether it is up,
 * and the requests it answered for this page.
 *
 * `register` stays in the remote, as for {@link LabServiceWorker}.
 */
export class LabApi {
	/** How many records the server log keeps */
	static readonly #logLimit = 8;

	/** The state of the API, from registration until the worker controls this page */
	static readonly starting: LabApiState = { ready: false, text: 'Starting the demo API…' };

	readonly #worker: LabServiceWorker<ApiRecord>;

	readonly state$: Observable<LabApiState>;

	/** The latest requests the API answered for this page, newest first */
	readonly log$: Observable<readonly ApiRecord[]>;

	constructor(register: () => Promise<ServiceWorkerRegistration>) {
		this.#worker = new LabServiceWorker<ApiRecord>(register);

		this.state$ = this.#worker.ready$.pipe(
			map((): LabApiState => ({ ready: true, text: '' })),
			catchError((error: Error) => of<LabApiState>({ ready: false, text: `The demo API did not start: ${error.message}` })),
			startWith(LabApi.starting),
			shareReplay(1),
		);

		this.log$ = this.#worker.reports$.pipe(
			scan((log, record) => [record, ...log].slice(0, LabApi.#logLimit), [] as readonly ApiRecord[]),
			startWith([] as readonly ApiRecord[]),
			shareReplay(1),
		);
	}
}
