import { Listen } from '@telperion/messenger';
import { IframeMessageHost } from '@telperion/messenger/iframe';
import { distinctUntilChanged, Observable, shareReplay } from 'rxjs';

/**
 * The lab frame's end of the plumbing channel ({@link LabChannel.of}): answers the docs page's
 * `LabClient` (`@osw/lab/page`). Reports the frame content's height, so the page sizes the frame;
 * remotes extend it with their own `@Listen` handlers.
 */
export class LabHost extends IframeMessageHost {
	/** The document's height, on every change */
	static readonly #height$ = new Observable<number>((subscriber) => {
		const root = document.documentElement;
		const observer = new ResizeObserver(() => subscriber.next(Math.ceil(root.getBoundingClientRect().height)));

		observer.observe(root);

		return () => observer.disconnect();
	}).pipe(distinctUntilChanged(), shareReplay({ bufferSize: 1, refCount: true }));

	@Listen('height')
	height() {
		return LabHost.#height$;
	}
}
