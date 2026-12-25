import { execFile, spawn } from 'node:child_process';

import { DevError } from './errors.mjs';

/** Runs docker without showing anything: its output, or `null` when it failed */
export const quiet = (...args) => new Promise((resolve) => {
	execFile('docker', args, { maxBuffer: 64 * 1024 * 1024 }, (error, stdout) => resolve(error ? null : stdout.trim()));
});

export const words = (text) => (text ?? '').split(/\s+/).filter(Boolean);

/** Runs docker to its end, showing its output; `stdin` is what the command reads */
export function docker(args, { stdin = '', env } = {}) {
	const child = spawn('docker', args, { env: { ...process.env, ...env }, stdio: ['pipe', 'inherit', 'inherit'] });
	child.stdin.on('error', () => {});
	child.stdin.end(stdin);
	return new Promise((resolve, reject) => {
		child.once('error', (error) => reject(new DevError(`Could not run docker: ${error.message}`)));
		child.once('exit', (code) => code === 0 ? resolve() : reject(new DevError(`docker ${args[0]} failed, see above`)));
	});
}

/** Runs docker for its output, or fails with its errors */
export const read = (args, { env } = {}) => new Promise((resolve, reject) => {
	execFile('docker', args, { env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) =>
		error ? reject(new DevError(`docker ${args[0]} failed: ${stderr.trim() || error.message}`)) : resolve(stdout));
});

/** What every container of a project carries (`docker ps --filter label=...`) */
export const LABELS = { project: 'dev.telperion.project', checkout: 'dev.telperion.checkout', path: 'dev.telperion.checkout-path', app: 'dev.telperion.app', part: 'dev.telperion.part' };

/** The labels of a container of an app, by the names above */
export const labelsOf = ({ root, config, checkout }, app, part) => ({
	[LABELS.project]: config.name, [LABELS.checkout]: checkout, [LABELS.path]: root, [LABELS.app]: app.name, [LABELS.part]: part,
});

export const labelFilters = (labels) => Object.entries(labels).flatMap(([key, value]) => ['--filter', `label=${LABELS[key]}=${value}`]);

/** The options of a container that runs once, next to an app: nothing but what is added to them */
export const CONFINED_RUN = ['run', '--rm', '--interactive', '--init', '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true', '--user', 'node', '--pull', 'never'];

/** Makes a volume or network that outlives the containers, unless it exists */
export const ensure = async (kind, name, project) =>
	await quiet(kind, 'inspect', name) ?? await quiet(kind, 'create', '--label', `${LABELS.project}=${project}`, name) ?? await quiet(kind, 'inspect', name);

export const appNetwork = (project, app) => `${project}-app-${app}`;

/** The networks shared by all checkouts: they outlive the infrastructure, so stopped app containers can start again */
export const ensureNetworks = (config, apps) => Promise.all(apps.map((app) => ensure('network', appNetwork(config.name, app), config.name)));
