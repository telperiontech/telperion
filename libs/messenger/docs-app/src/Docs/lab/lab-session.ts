import { Request } from '@telperion/messenger';
import { IframeMessageClient } from '@telperion/messenger/iframe';
import { defer, merge, share, timer, type Observable } from 'rxjs';
import { LabChannel, Scenario, type ScenarioCall, type ScenarioClient } from '../../scenarios';
import { Wire, type RealmWireEvent } from '../../wire';
import type { LabDemo } from './lab-url';

/** The client end of the iframe demo, on the docs page; the lab frame is the host */
class PageDemoClient extends IframeMessageClient implements ScenarioClient {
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

/** The page's end of the lab plumbing. Plain `@Request`: it is not recorded */
class ControlClient extends IframeMessageClient {
	@Request('wire')
	wire(): Observable<RealmWireEvent> {
		return null!;
	}

	@Request('worker/run')
	runInWorker(_call: ScenarioCall): Observable<unknown> {
		return null!;
	}
}

/**
 * The docs page's side of one lab frame: sends the demo's requests and merges the wire events
 * of every realm taking part (the page itself, the frame and the frame's worker).
 */
export class LabSession {
	/** Wire events of the page, the lab frame and its worker, in arrival order */
	readonly wire$: Observable<RealmWireEvent>;

	/** Sends one scenario request: from the page itself (iframe demo) or from the lab to its worker */
	readonly run: (call: ScenarioCall) => Observable<unknown> | Promise<unknown>;

	/** `frame` resolves once the lab frame has loaded, so no request is posted before it listens */
	constructor(demo: LabDemo, frame: Promise<HTMLIFrameElement>) {
		const control = new ControlClient(LabChannel.control, frame);

		this.wire$ = merge(
			Wire.events$.pipe(Wire.inRealm('page')),
			// The request is sent when called: only once something reads the wire
			defer(() => control.wire()),
			// A grace period: StrictMode's re-subscription must not send a second wire request
		).pipe(share({ resetOnRefCountZero: () => timer(1000) }));

		const client = demo === 'iframe' ? new PageDemoClient(LabChannel.demo, frame) : undefined;

		this.run = client ? (call) => Scenario.run(client, call) : (call) => control.runInWorker(call);
	}
}
