import { LabClient } from '@osw/lab/page';
import { Request } from '@telperion/messenger';
import type { DemoExchange, DemoSend } from '../../demos';

/** The page's end of the lab: asks it to send a demo's request to the demo's Nest app */
export class NestLabClient extends LabClient {
	@Request('send', { single: true })
	send(_send: DemoSend): Promise<DemoExchange> {
		return null!;
	}
}
