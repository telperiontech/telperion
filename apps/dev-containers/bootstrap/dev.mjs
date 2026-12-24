#!/usr/bin/env node
// Starts this project's development containers: https://github.com/telperiontech/telperion/tree/main/apps/dev-containers
//
// The CLI and the containers come from one image, named here by its digest, so they always fit each other and nothing is
// installed on the host. To update, change IMAGE. DEV_CONTAINERS_IMAGE=<local tag> tries out an image that is not released.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const IMAGE = 'ghcr.io/telperiontech/dev-containers:<version>@sha256:<digest>';

const docker = (args, stdio = 'inherit') => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', stdio] }).trim();
const fail = (message) => {
	console.error(message);
	process.exit(1);
};

/** The checkout: the closest folder above this file that has a dev-containers.json */
const findRoot = (folder) => existsSync(join(folder, 'dev-containers.json')) ? folder
	: dirname(folder) === folder ? fail('There is no dev-containers.json above this file') : findRoot(dirname(folder));

function imageId(image) {
	const inspect = (stdio) => docker(['image', 'inspect', '--format', '{{.Id}}', image], stdio);
	try {
		return inspect('ignore');
	} catch {
		try {
			execFileSync('docker', ['pull', image], { stdio: 'inherit' });
			return inspect();
		} catch {
			return fail(`Could not get ${image}. Is Docker Desktop running?`);
		}
	}
}

/** Copies the CLI out of the image, once per image; the container this needs is never started */
function extractCli(image) {
	const cache = join(homedir(), '.cache', 'dev-containers');
	const folder = join(cache, imageId(image).replace('sha256:', ''));
	if (!existsSync(folder)) {
		mkdirSync(cache, { recursive: true });
		const partial = mkdtempSync(join(cache, 'partial-'));
		const container = docker(['create', '--network', 'none', image]);
		try {
			docker(['cp', '--quiet', `${container}:/opt/dev-containers/cli/.`, partial]);
			renameSync(partial, folder);
		} catch (error) {
			rmSync(partial, { recursive: true, force: true });
			// Another start of the same image was faster
			if (!existsSync(folder)) {
				throw error;
			}
		} finally {
			docker(['rm', container]);
		}
	}
	return folder;
}

const local = process.env.DEV_CONTAINERS_IMAGE;
if (local) {
	console.warn(`Using the image ${local} (DEV_CONTAINERS_IMAGE)`);
} else if (!/@sha256:[0-9a-f]{64}$/.test(IMAGE)) {
	fail('IMAGE in this file must name the image by its digest: <image>:<version>@sha256:<digest>');
}
const image = local || IMAGE;
const { main } = await import(pathToFileURL(join(extractCli(image), 'main.mjs')).href);
await main({ image, root: findRoot(dirname(fileURLToPath(import.meta.url))), args: process.argv.slice(2) });
