import { Request } from '@telperion/messenger';
import { IframeMessageClient } from '@telperion/messenger/iframe';
import { defer, share, timer, type Observable } from 'rxjs';

/**
 * The docs page's end of a lab frame's plumbing channel ({@link LabChannel.of}); the frame's
 * `LabHost` (`@osw/lab/frame`) answers it. Remotes extend it with their own `@Request` stubs.
 */
export class LabClient extends IframeMessageClient {
	/** The frame content's height, on every change */
	readonly height$: Observable<number> = LabClient.lazy(() => this.height());

	@Request('height')
	height(): Observable<number> {
		return null!;
	}

	/**
	 * A stream request sent when first read, and shared by its readers. messenger sends a request
	 * as soon as its stub is called; this defers the call. A grace period: StrictMode's
	 * re-subscription must not send a second request.
	 */
	static lazy<T>(request: () => Observable<T>): Observable<T> {
		return defer(request).pipe(share({ resetOnRefCountZero: () => timer(1000) }));
	}
}
