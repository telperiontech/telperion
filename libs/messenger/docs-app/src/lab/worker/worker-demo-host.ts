import { WorkerMessageHost } from '@telperion/messenger/worker';
import { Scenario } from '../../scenarios';
import { Wire } from '../../wire';

/** The host end of the worker demo, inside the worker; the lab's main thread is the client */
export class WorkerDemoHost extends WorkerMessageHost {
	@Wire.Listen('echo')
	echo(text: string) {
		return Scenario.echo(text);
	}

	@Wire.Listen('countdown')
	countdown(from: number) {
		return Scenario.countdown(from);
	}

	@Wire.Listen('fail')
	fail(reason: string) {
		return Scenario.fail(reason);
	}

	@Wire.Listen('silent')
	silent() {
		return Scenario.silent();
	}
}
