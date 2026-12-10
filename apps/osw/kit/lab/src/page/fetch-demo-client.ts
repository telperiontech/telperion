import { Request } from '@telperion/messenger';
import type { FetchDemoExchange, FetchDemoSend } from '../fetch-demo';
import { LabClient } from './lab-client';

/** The docs page's end of request demos: asks the lab frame (`FetchDemoHost`) to send a demo's request */
export class FetchDemoClient extends LabClient {
	@Request('send', { single: true })
	send(_send: FetchDemoSend): Promise<FetchDemoExchange> {
		return null!;
	}
}
