import { LabHost as LabFrameHost } from '@osw/lab/frame';
import { Listen } from '@telperion/messenger';
import type { UpcomingMessage } from '@telperion/messenger/iframe';
import { switchMap, take } from 'rxjs';
import { LAB_CHANNEL, type DemoSend } from '../demos';
import { DemoFetch } from './demo-fetch';
import { LabServer } from './lab-server';

/** The lab's end of the docs page's requests: sends a demo's request once the Nest apps are up */
export class LabHost extends LabFrameHost {
	constructor() {
		super(LAB_CHANNEL);
	}

	@Listen('send')
	send({ data }: UpcomingMessage<DemoSend>) {
		return LabServer.ready$.pipe(
			take(1),
			switchMap(() => DemoFetch.send(data)),
		);
	}
}
