// The pnpm workspace on the host, read without pnpm: its packages, what depends on what, and what crosses into a container.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DevError } from './errors.mjs';

/** The root files every tool looks for; an app gets the ones that exist */
const ROOT_FILES = /^(package\.json|pnpm-workspace\.yaml|nx\.json|tsconfig[^/]*\.json)$/;

const unquote = (text) => /^(['"])(.*)\1$/.exec(text)?.[2] ?? text;

/**
 * A top-level list of strings in a YAML file: the block form (`- 'apps/*'`) or the flow form (`['apps/*']`). That is all
 * pnpm-workspace.yaml needs; anything else under the key is an error, not a guess.
 */
export function yamlList(text, key) {
	const lines = text.split(/\r?\n/).map((line) => line.replace(/(^|\s)#.*$/, '').trimEnd());
	const start = lines.findIndex((line) => line.startsWith(`${key}:`));
	if (start < 0) {
		return [];
	}
	const inline = lines[start].slice(key.length + 1).trim();
	const next = lines.findIndex((line, index) => index > start && /^[^\s-]/.test(line));
	const block = lines.slice(start + 1, next < 0 ? undefined : next).map((line) => line.trim()).filter(Boolean);
	const flow = /^\[(.*)\]$/.exec([inline, ...block].join(' '));
	const items = flow ? flow[1].split(',').map((item) => item.trim()).filter(Boolean) : block.map((line) => /^-\s+(\S.*)$/.exec(line)?.[1]);
	if ((!flow && inline) || items.includes(undefined)) {
		throw new DevError(`pnpm-workspace.yaml: "${key}" must be a plain list of strings`);
	}
	return items.map(unquote);
}

/** The keys of a top-level YAML map whose value is `true` (pnpm's `allowBuilds`) */
export const yamlTrueKeys = (text, key) => {
	const block = new RegExp(`^${key}:[ \\t]*(?:#.*)?\\r?\\n((?:[ \\t]+.*(?:\\r?\\n|$)|\\r?\\n)*)`, 'm').exec(text)?.[1] ?? '';
	return [...block.matchAll(/^[ \t]+(.+?):[ \t]*true[ \t]*(?:#.*)?$/gm)].map(([, name]) => unquote(name));
};

const foldersIn = (path) => readdirSync(path, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== 'node_modules' && !entry.name.startsWith('.')).map(({ name }) => name);

/** What a path with `*` (within a name) or `**` (any depth) stands for, relative to the root */
export function expandGlob(root, pattern) {
	const expand = (base, [segment, ...rest]) => {
		if (segment === undefined) {
			return [base];
		}
		const at = (name) => base === '.' ? name : `${base}/${name}`;
		if (segment === '**') {
			return [...expand(base, rest), ...foldersIn(join(root, base)).flatMap((name) => expand(at(name), [segment, ...rest]))];
		}
		if (!segment.includes('*')) {
			return existsSync(join(root, base, segment)) ? expand(at(segment), rest) : [];
		}
		const matcher = new RegExp(`^${segment.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
		return existsSync(join(root, base)) ? foldersIn(join(root, base)).filter((name) => matcher.test(name)).flatMap((name) => expand(at(name), rest)) : [];
	};
	return [...new Set(expand('.', pattern.split('/').filter((segment) => segment && segment !== '.')))].sort();
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** @returns {{ dir: string, manifest: object }[]} the root (dir ".") and the packages of pnpm-workspace.yaml */
export function readPackages(root) {
	const file = join(root, 'pnpm-workspace.yaml');
	const globs = existsSync(file) ? yamlList(readFileSync(file, 'utf8'), 'packages') : [];
	const expandAll = (patterns) => patterns.flatMap((pattern) => expandGlob(root, pattern));
	const excluded = new Set(expandAll(globs.filter((glob) => glob.startsWith('!')).map((glob) => glob.slice(1))));
	const dirs = new Set(['.', ...expandAll(globs.filter((glob) => !glob.startsWith('!')))]);
	return [...dirs].filter((dir) => !excluded.has(dir) && existsSync(join(root, dir, 'package.json')))
		.map((dir) => ({ dir, manifest: readJson(join(root, dir, 'package.json')) }));
}

export const isWithin = (paths, file) => paths.some((path) => path === '.' || file === path || file.startsWith(`${path}/`));

const dependenciesOf = ({ manifest }) => ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'].flatMap((field) => Object.keys(manifest[field] ?? {}));

/** The packages in an app's folders (`own`), and those with the workspace packages they depend on, however far (`all`) */
export function packagesOf(app, packages) {
	const own = packages.filter(({ dir }) => dir === '.' ? app.paths.includes('.') : isWithin(app.paths, dir));
	const byName = new Map(packages.filter(({ dir }) => dir !== '.').map((item) => [item.manifest.name, item]));
	const all = new Set(own);
	// A Set hands out what is added while it is walked
	for (const item of all) {
		dependenciesOf(item).filter((name) => byName.has(name)).forEach((name) => all.add(byName.get(name)));
	}
	return { own, all: [...all] };
}

/** The files and folders of the checkout that an app's container gets a copy of */
export const sourcePaths = (root, app, packages, shared) => [...new Set([
	...readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isFile() && ROOT_FILES.test(entry.name)).map(({ name }) => name),
	...app.paths,
	...packagesOf(app, packages).all.map(({ dir }) => dir),
	...shared,
])];
