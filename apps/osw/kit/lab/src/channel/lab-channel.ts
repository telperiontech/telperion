/**
 * Messenger channels between a docs page and its lab frames. Namespaced by remote, so a lab never
 * answers another remote's messenger traffic in the shell.
 */
export class LabChannel {
	/** `osw-<remote>:<name>`; `lab` is the channel of the lab plumbing ({@link LabClient}, {@link LabHost}) */
	static of(remote: string, name = 'lab'): string {
		return `osw-${remote}:${name}`;
	}
}
