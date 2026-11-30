import { Request } from '@telperion/messenger';
import { WorkerMessageClient } from '@telperion/messenger/worker';
import type { Observable } from 'rxjs';
import type { ScenarioClient } from '../scenarios';
import { Wire, type RealmWireEvent, type WireEvent } from '../wire';

/** The client end of the worker demo, on the lab's main thread */
class WorkerDemoClient extends WorkerMessageClient implements ScenarioClient {
	@Wire.Request('echo', { single: true })
	echo(_text: string): Promise<string> {
		return null!;
	}

	@Wire.Request('countdown')
	countdown(_from: number): Observable<number> {
		return null!;
	}

	@Wire.Request('fail', { single: true })
	fail(_reason: string): Promise<never> {
		return null!;
	}

	@Wire.Request('silent', { single: true })
	silent(_note: string): Promise<never> {
		return null!;
	}
}

/** Reads the worker's wire events. Plain `@Request`: the plumbing is not recorded */
class WorkerWireClient extends WorkerMessageClient {
	@Request('wire')
	wire(): Observable<WireEvent> {
		return null!;
	}
}

/** The worker the lab starts for the worker demo, with a demo client and the worker's wire events */
export class WorkerDemo {
	readonly scenarios: ScenarioClient;
	readonly wire$: Observable<RealmWireEvent>;

	constructor() {
		const worker = new Worker(new URL('./worker/worker.ts', import.meta.url), { name: 'messenger-lab' });

		this.scenarios = new WorkerDemoClient(worker);
		this.wire$ = new WorkerWireClient(worker).wire().pipe(Wire.inRealm('worker'));
	}
}
