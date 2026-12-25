// dev-containers.json, checked and brought into one form: every option present, every list a list of plain values.

import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

import { contradictionsOf } from './contradictions.mjs';
import { DevError } from './errors.mjs';
import { problemsOf } from './json-schema.mjs';
import { expandGlob } from './workspace.mjs';

export const CONFIG_FILE = 'dev-containers.json';
const SCHEMA = JSON.parse(readFileSync(new URL('./schema/dev-containers.schema.json', import.meta.url), 'utf8'));

/** `10100` and `"11100:10100"` → `{ host, container }` */
const port = (value) => {
	const [host, container = host] = String(value).split(':').map(Number);
	return { host, container };
};

/** `"api"`, `["api", "npm"]` or nothing → a list */
const list = (value) => [value ?? []].flat();

const normalizeService = ([name, { ports, subdomain }]) => [name, { name, ports: ports.map(port), subdomains: list(subdomain) }];

/** The app's own folders; an app that names none is the workspace folder with its name */
function ownPaths(root, name, paths, packages) {
	if (!paths) {
		const folders = packages.map(({ dir }) => dir).filter((dir) => posix.basename(dir) === name);
		if (folders.length !== 1) {
			throw new DevError(`apps.${name}: ${folders.length ? `several workspace folders have this name (${folders.join(', ')})` : 'no workspace folder has this name'}. Name its folders in "paths".`);
		}
		return folders;
	}
	return paths.flatMap((path) => {
		const found = expandGlob(root, posix.normalize(path).replace(/\/$/, ''));
		if (!found.length) {
			throw new DevError(`apps.${name}.paths: nothing matches ${path}`);
		}
		return found;
	});
}

function normalizeApp(root, name, app, packages) {
	const paths = ownPaths(root, name, app.paths, packages);
	return {
		name,
		paths,
		cwd: posix.normalize(app.cwd ?? paths[0]),
		script: app.script ?? 'serve',
		ports: (app.ports ?? []).map(port),
		debugPorts: (app.debugPorts ?? []).map(port),
		envFile: app.envFile,
		env: app.env ?? {},
		subdomains: list(app.subdomain),
		uses: app.uses ?? [],
		egress: app.egress ?? 'none',
		memory: app.memory ?? '3g',
		export: app.export && { from: posix.normalize(app.export.from), to: posix.normalize(app.export.to ?? app.export.from) },
	};
}

function assertNone(problems) {
	if (problems.length) {
		throw new DevError(`${CONFIG_FILE} is not valid:\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
	}
}

/** @param packages the workspace's packages (workspace.mjs) */
export function readConfig(root, packages) {
	let raw;
	try {
		raw = JSON.parse(readFileSync(join(root, CONFIG_FILE), 'utf8'));
	} catch (error) {
		throw new DevError(`${CONFIG_FILE}: ${error.message}`);
	}
	assertNone(problemsOf(SCHEMA, raw));
	const missing = [raw.infrastructure, ...(raw.shared ?? []), ...(raw.envTemplates ?? [])].filter((path) => path && !existsSync(join(root, path)));
	if (missing.length) {
		throw new DevError(`${CONFIG_FILE} names files that do not exist: ${missing.join(', ')}`);
	}
	const config = {
		name: raw.name,
		registry: raw.registry,
		infrastructure: raw.infrastructure,
		services: Object.fromEntries(Object.entries(raw.services ?? {}).map(normalizeService)),
		tunnel: raw.tunnel && { identity: '.workspace/dev.env', ...raw.tunnel },
		envTemplates: raw.envTemplates ?? [],
		shared: raw.shared ?? [],
		apps: Object.fromEntries(Object.entries(raw.apps).map(([name, app]) => [name, normalizeApp(root, name, app, packages)])),
	};
	assertNone(contradictionsOf(config));
	return config;
}
