// Copies an app's build to the host. The container never writes there: a container of its own reads the app's volume,
// without network or any other mount, and this process, on the host, checks and writes what it sends.

import { spawn } from 'node:child_process';

import { workspaceVolume } from './compose.mjs';
import { CONFINED_RUN, labelsOf } from './docker.mjs';
import { DevError } from './errors.mjs';
import { writeBuild } from './export-files.mjs';
import { readBuilds } from './export-stream.mjs';

/** Receives builds until the container ends; a refused build is reported and the next one is awaited */
function receive(context, app, args) {
	const { root, project, image } = context;
	// Labelled like the app's other containers, so stop and recreate find it: it holds the app's volume
	const labels = Object.entries(labelsOf(context, app, 'export')).flatMap(([key, value]) => ['--label', `${key}=${value}`]);
	const child = spawn('docker', [...CONFINED_RUN, '--network', 'none', '--memory', '512m', ...labels, '--volume', `${project}_${workspaceVolume(app.name)}:/workspace:ro`, image, 'export-build', app.export.from, ...args],
		{ stdio: ['pipe', 'pipe', 'ignore'] });
	child.stdin.on('error', () => {});
	child.on('error', () => {});
	const report = (error) => {
		if (!(error instanceof DevError) && !error.code) {
			throw error;
		}
		console.error(`\r\nNot exported to ${app.export.to}: ${error.message}\r`);
	};
	const done = (async () => {
		try {
			for await (const entries of readBuilds(child.stdout)) {
				if (entries.length) {
					await writeBuild(root, app.export.to, entries)
						.then((count) => count && console.log(`\r\nExported to ${app.export.to} (${count} of ${entries.length} files changed)\r`))
						.catch(report);
				}
			}
		} catch (error) {
			report(error);
			child.kill();
		}
	})();
	return { child, done };
}

/** @returns a function that stops watching; given `true`, for a script that finished by itself, it copies the last state */
export function exportBuilds(context, app) {
	if (!app.export) {
		return async () => {};
	}
	const { child, done } = receive(context, app, ['--watch']);
	return async (isFinished) => {
		child.stdin.end();
		await done;
		if (isFinished) {
			await receive(context, app, []).done;
		}
	};
}
