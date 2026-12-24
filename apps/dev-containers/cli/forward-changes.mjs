import { spawn } from 'node:child_process';
import { statSync, watch } from 'node:fs';
import { join } from 'node:path';

/** Folders that change a lot and never cross; git ignores them in the container too, this only saves the trip */
const NOISE = /(^|\/)(node_modules|dist|\.angular|\.git)(\/|$)/;

/**
 * Names the paths that change on the host to the mirror container, which copies them at once (image/bin/mirror-source).
 * Only names go in: the container reads the files from its read-only mount.
 *
 * @returns a function that stops it
 */
export function forwardChanges(root, paths, container) {
	const forwarder = spawn('docker', ['exec', '--interactive', container, 'sh', '-c', 'cat > /tmp/changes'], { stdio: ['pipe', 'ignore', 'ignore'] });
	// The container stops first at the end; the pipe breaking then is expected
	forwarder.stdin.on('error', () => {});
	forwarder.on('error', () => {});
	const folders = paths.filter((path) => statSync(join(root, path), { throwIfNoEntry: false })?.isDirectory());
	const watchers = folders.map((folder) => watch(join(root, folder), { recursive: true }, (_event, file) => {
		const path = file && (folder === '.' ? file : `${folder}/${file}`).replaceAll('\\', '/');
		if (path && !NOISE.test(path) && !path.includes('\n')) {
			forwarder.stdin.write(`${path}\n`);
		}
	}));
	// A folder that is deleted ends its watcher; the mirror's full pass covers what follows
	watchers.forEach((watcher) => watcher.on('error', () => {}));
	return () => {
		watchers.forEach((watcher) => watcher.close());
		forwarder.kill();
	};
}
