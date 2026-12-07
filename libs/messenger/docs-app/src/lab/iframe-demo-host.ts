import { IframeMessageHost, type UpcomingMessage } from '@telperion/messenger/iframe';
import { LabChannels, Scenario } from '../scenarios';
import { Wire } from '../wire';

/**
 * The host end of the iframe demo, in the lab frame; the docs page is the client. It has no
 * target frame (it answers its parent), so its listeners receive `{ data, sender }`.
 */
export class IframeDemoHost extends IframeMessageHost {
	constructor() {
		super(LabChannels.demo);
	}

	@Wire.Listen('echo')
	echo({ data }: UpcomingMessage<string>) {
		return Scenario.echo(data);
	}

	@Wire.Listen('countdown')
	countdown({ data }: UpcomingMessage<number>) {
		return Scenario.countdown(data);
	}

	@Wire.Listen('fail')
	fail({ data }: UpcomingMessage<string>) {
		return Scenario.fail(data);
	}

	@Wire.Listen('silent')
	silent() {
		return Scenario.silent();
	}
}
