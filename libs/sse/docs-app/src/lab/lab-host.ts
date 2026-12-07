import { LabHost as LabFrameHost } from '@osw/lab/frame';
import { Listen } from '@telperion/messenger';
import type { UpcomingMessage } from '@telperion/messenger/iframe';
import type { SseMessage } from '@telperion/sse';
import { catchError, concat, concatWith, defer, map, merge, of, share, Subject, switchMap, take, type Observable } from 'rxjs';
import { LAB_CHANNEL, LabRecords, type LabRecord, type ScenarioName } from '../scenarios';
import { LabServer } from './lab-server';
import { ScenarioClients } from './scenario-clients';

/**
 * The lab's end of the docs page's requests: runs one scenario at a time with a real `SseClient`
 * against the Service Worker, and streams the timeline of both ends to the page.
 */
export class LabHost extends LabFrameHost {
	readonly #runs = new Subject<ScenarioName | null>();

	/** The client's records of the current run; a new run, or a stop, ends the previous one */
	readonly #client$: Observable<LabRecord> = this.#runs.pipe(
		switchMap((name) => (name ? LabHost.#run(name) : of(LabRecords.create('client', 'stopped', 'Unsubscribed')))),
	);

	/** One timeline for every reader: a second `log` request must not open a second connection */
	readonly #log$ = merge(this.#client$, LabServer.records$).pipe(share());

	constructor() {
		super(LAB_CHANNEL);
	}

	@Listen('log')
	log() {
		return this.#log$;
	}

	@Listen('run')
	run({ data }: UpcomingMessage<ScenarioName>) {
		this.#runs.next(data);

		return of(data);
	}

	@Listen('stop')
	stop() {
		this.#runs.next(null);

		return of(null);
	}

	@Listen('drop')
	drop() {
		return LabServer.drop().pipe(map(() => null));
	}

	static #run(name: ScenarioName): Observable<LabRecord> {
		return concat(
			of(LabRecords.create('client', 'run', `connect('${name}')`)),
			LabServer.ready$.pipe(
				take(1),
				switchMap(() => ScenarioClients.connect(name)),
				map(LabHost.#record),
				// Deferred: the record's time is when the stream completes, not when the run starts
				concatWith(defer(() => of(LabRecords.create('client', 'complete', 'Stream completed')))),
				catchError((error: Error) => of(LabRecords.create('client', 'error', error.name, error.message))),
			),
		);
	}

	static #record(message: SseMessage): LabRecord {
		switch (message.type) {
			case 'open':
				return LabRecords.create('client', 'open', `${message.response.status} ${message.response.statusText}`.trim());
			case 'event':
				return LabRecords.create('client', 'event', `${message.event.type} #${message.event.id || '–'}`, message.event.data);
			case 'reconnecting':
				return LabRecords.create(
					'client',
					'reconnecting',
					`in ${message.delay} ms`,
					message.error === undefined ? 'The server ended the connection' : String(message.error),
				);
		}
	}
}
