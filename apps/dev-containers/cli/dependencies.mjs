// The dependencies: one volume per lockfile, shared by the apps and by every checkout with the same lockfile. Two
// containers fill it: one downloads with the registry token and runs no install script, the next runs the allowed install
// scripts and has no token. Neither sees the checkout; they get the manifests over stdin.

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { mountPoints } from './compose.mjs';
import { CONFINED_RUN, docker, ensure, LABELS, quiet } from './docker.mjs';
import { DevError } from './errors.mjs';
import { yamlList, yamlTrueKeys } from './workspace.mjs';

const { installer } = JSON.parse(readFileSync(new URL('./image.json', import.meta.url), 'utf8'));

/** Next to the manifests, what `pnpm install` reads */
const INSTALL_FILES = ['pnpm-lock.yaml', 'pnpm-workspace.yaml', '.npmrc', '.pnpmfile.cjs'];
const CREDENTIAL = /^.*(_auth|_password|username|certfile|keyfile|\bkey\b|\bcert\b).*$/gim;

const readText = (path) => existsSync(path) ? readFileSync(path, 'utf8').replaceAll('\r\n', '\n') : undefined;

/** Everything the install needs, except the token */
export function installRequest(root, config, packages) {
	const text = (file) => readText(join(root, file));
	if (!text('pnpm-lock.yaml')) {
		throw new DevError('There is no pnpm-lock.yaml. The containers install exactly what it says.');
	}
	const { manifest } = packages.find(({ dir }) => dir === '.');
	const workspaceFile = text('pnpm-workspace.yaml') ?? '';
	const patches = existsSync(join(root, 'patches')) ? readdirSync(join(root, 'patches'), { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1).replaceAll('\\', '/')) : [];
	const files = [...INSTALL_FILES, ...patches, ...packages.map(({ dir }) => dir === '.' ? 'package.json' : `${dir}/package.json`)]
		.map((file) => [file, text(file)]).filter(([, content]) => content !== undefined);
	return {
		packageManager: manifest.packageManager,
		node: [
			{ file: 'package.json (engines.node)', range: manifest.engines?.node },
			...['.nvmrc', '.node-version'].map((file) => ({ file, range: text(file)?.trim().replace(/^v/, '') })),
		].filter(({ range }) => range),
		registry: config.registry,
		builds: [...new Set([...(manifest.pnpm?.onlyBuiltDependencies ?? []), ...yamlList(workspaceFile, 'onlyBuiltDependencies'), ...yamlTrueKeys(workspaceFile, 'allowBuilds')])].sort(),
		// A credential in the project's .npmrc would stay in the volume, where the install scripts could read it
		files: Object.fromEntries(files.map(([file, content]) => [file, file === '.npmrc' ? content.replace(CREDENTIAL, '') : content])),
		mountPoints: mountPoints(packages),
	};
}

/** Manifests are left out, because their scripts change often: a dependency that changes in one changes the lockfile */
export function dependencyVolume(project, { files, packageManager, node, builds, mountPoints: points }) {
	const decisive = [installer, packageManager, node, builds, points, Object.entries(files).filter(([file]) => !/(^|\/)package\.json$/.test(file))];
	return `${project}-dependencies-${createHash('sha256').update(JSON.stringify(decisive)).digest('hex').slice(0, 12)}`;
}

/** The private registry's token: its one line of ~/.npmrc, never the rest of the file */
export function registryToken(registry, { env = process.env, npmrc = readText(join(homedir(), '.npmrc')) ?? '' } = {}) {
	const prefix = `//${registry?.host}/:_authToken`;
	const line = npmrc.split('\n').map((text) => text.split('=')).find(([key]) => key.trim() === prefix);
	const value = line?.slice(1).join('=').trim().replace(/^"(.*)"$/, '$1').replace(/\$\{([^}]+)\}/g, (_reference, name) => env[name] ?? '');
	return registry && (env[registry.tokenEnv] || value || undefined);
}

/** Runs both steps unless the volume is complete */
export async function installDependencies({ root, image, config, packages }) {
	const request = installRequest(root, config, packages);
	const volume = dependencyVolume(config.name, request);
	await ensure('volume', volume, config.name);

	const inVolume = ['--volume', `${volume}:/workspace`];
	if (await quiet(...CONFINED_RUN, '--network', 'none', ...inVolume, image, 'test', '-e', '/workspace/.complete') !== null) {
		return volume;
	}
	const token = registryToken(config.registry);
	if (config.registry && !token) {
		console.warn(`No token for ${config.registry.host} in ~/.npmrc${config.registry.tokenEnv ? ` or ${config.registry.tokenEnv}` : ''}: its packages will not install.`);
	}

	const network = `${config.name}-install`;
	await ensure('network', network, config.name);
	// Install scripts are third-party code, so both steps are behind the same firewall as an app
	const firewall = await quiet('run', '--detach', '--rm', '--init', '--read-only', '--cap-drop', 'ALL', '--cap-add', 'NET_ADMIN', '--security-opt', 'no-new-privileges:true', '--user', 'root',
		'--pull', 'never', '--tmpfs', '/tmp', '--tmpfs', '/run', '--memory', '64m', '--network', network, '--env', 'EGRESS=public', '--label', `${LABELS.project}=${config.name}`, image, 'confine-network');
	try {
		if (!firewall || await quiet('exec', firewall, 'timeout', '30', 'sh', '-c', 'until test -e /tmp/ready; do sleep 0.1; done') === null) {
			throw new DevError('The firewall of the install did not start. Is Docker Desktop running?');
		}
		const step = [...CONFINED_RUN, '--network', `container:${firewall}`, '--tmpfs', '/tmp:exec,mode=1777', '--env', 'HOME=/tmp/home', '--env', 'npm_config_update_notifier=false', ...inVolume];
		const { builds, ...install } = request;
		await docker([...step, '--volume', `${config.name}-pnpm-store:/store`, image, 'flock', '/workspace/.lock', 'install-dependencies'], { stdin: JSON.stringify({ ...install, token }) });
		await docker([...step, '--tmpfs', '/store:mode=1777', image, 'flock', '/workspace/.lock', 'build-dependencies', ...builds]);
	} finally {
		if (firewall) {
			await quiet('rm', '--force', firewall);
		}
	}
	return volume;
}
