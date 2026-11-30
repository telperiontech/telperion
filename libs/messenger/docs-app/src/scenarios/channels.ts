/**
 * Iframe channels between the docs page and the lab frame. Namespaced, so they never answer
 * another remote's messenger traffic in the shell.
 */
export const LabChannel = {
	/** The iframe demo itself: the page's client, the lab's host */
	demo: 'osw-messenger:demo',
	/** Lab plumbing, with plain (unrecorded) decorators: the wire stream and scenario runs */
	control: 'osw-messenger:control',
} as const;
