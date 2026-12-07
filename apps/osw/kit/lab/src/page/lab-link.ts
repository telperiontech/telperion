import type { LabClient } from './lab-client';

/**
 * The docs page's link to one lab frame: the frame, once it has loaded, and the client posting to
 * it. Requests wait for the load, so none is posted before the frame listens.
 */
export class LabLink<C extends LabClient = LabClient> {
	readonly #loads = Promise.withResolvers<HTMLIFrameElement>();

	/** The lab frame, once it has loaded */
	readonly frame: Promise<HTMLIFrameElement> = this.#loads.promise;

	readonly client: C;

	/** `create` builds the client (or clients) on the frame, see {@link useLabLink} */
	constructor(create: (frame: Promise<HTMLIFrameElement>) => C) {
		this.client = create(this.frame);
	}

	/** The frame's `load` event, see {@link LabFrame} */
	readonly loaded = (frame: HTMLIFrameElement): void => this.#loads.resolve(frame);
}
