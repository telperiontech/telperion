import { LabChannel } from '@osw/lab';

/** Iframe channels between the docs page and the lab frame */
export const LabChannels = {
	/** The iframe demo itself: the page's client, the lab's host */
	demo: LabChannel.of('messenger', 'demo'),
	/** Lab plumbing, with plain (unrecorded) decorators: the frame's height, the wire stream and scenario runs */
	control: LabChannel.of('messenger'),
} as const;
