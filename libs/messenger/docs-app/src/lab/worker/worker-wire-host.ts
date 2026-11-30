import { Listen } from '@telperion/messenger';
import { WorkerMessageHost } from '@telperion/messenger/worker';
import { Wire } from '../../wire';

/** Streams the worker's wire events to the lab's main thread. Plain `@Listen`: the plumbing is not recorded */
export class WorkerWireHost extends WorkerMessageHost {
	@Listen('wire')
	wire() {
		return Wire.events$;
	}
}
