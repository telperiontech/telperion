import { LabHost } from '@osw/lab/frame';
import { Listen } from '@telperion/messenger';
import type { UpcomingMessage } from '@telperion/messenger/iframe';
import { EMPTY, merge, throwError } from 'rxjs';
import { LabChannels, Scenario, type ScenarioCall } from '../scenarios';
import { Wire } from '../wire';
import type { WorkerDemo } from './worker-demo';

/**
 * The lab's plumbing towards the docs page, with plain decorators so it is not recorded itself:
 * streams the wire events of the lab and its worker, and runs the worker demo's requests.
 */
export class ControlHost extends LabHost {
	readonly #worker?: WorkerDemo;

	constructor(worker?: WorkerDemo) {
		super(LabChannels.control);

		this.#worker = worker;
	}

	@Listen('wire')
	wire() {
		return merge(Wire.events$.pipe(Wire.inRealm('lab')), this.#worker?.wire$ ?? EMPTY);
	}

	@Listen('worker/run')
	run({ data }: UpcomingMessage<ScenarioCall>) {
		return this.#worker ? Scenario.run(this.#worker.scenarios, data) : throwError(() => new Error('This lab has no worker'));
	}
}
