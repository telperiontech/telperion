import { Request } from '@telperion/messenger';
import { IframeMessageClient } from '@telperion/messenger/iframe';
import { defer, share, timer, type Observable } from 'rxjs';
import { LAB_CHANNEL, type LabRecord, type ScenarioName } from '../../scenarios';

/** The page's end of the lab: asks it to run, stop and break streams, and reads its timeline */
class LabClient extends IframeMessageClient {
	@Request('log')
	log(): Observable<LabRecord> {
		return null!;
	}

	@Request('run', { single: true })
	run(_name: ScenarioName): Promise<ScenarioName> {
		return null!;
	}

	@Request('stop', { single: true })
	stop(): Promise<null> {
		return null!;
	}

	@Request('drop', { single: true })
	drop(): Promise<null> {
		return null!;
	}
}

/** The docs page's side of one lab frame */
export class LabSession {
	/** The timeline of the lab's client and its Service Worker, in arrival order */
	readonly log$: Observable<LabRecord>;

	readonly #client: LabClient;

	/** `frame` resolves once the lab frame has loaded, so no request is posted before it listens */
	constructor(frame: Promise<HTMLIFrameElement>) {
		this.#client = new LabClient(LAB_CHANNEL, frame);
		// The request is sent when called: only once something reads the log.
		// A grace period: StrictMode's re-subscription must not send a second log request
		this.log$ = defer(() => this.#client.log()).pipe(share({ resetOnRefCountZero: () => timer(1000) }));
	}

	run(name: ScenarioName): Promise<unknown> {
		return this.#client.run(name);
	}

	stop(): Promise<unknown> {
		return this.#client.stop();
	}

	drop(): Promise<unknown> {
		return this.#client.drop();
	}
}
