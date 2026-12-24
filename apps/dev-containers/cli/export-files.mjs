// Writes a build that came out of a container into one folder of the host. Everything about it is hostile: it is checked
// whole before the first byte is written, and refused whole when anything in it is not a plain file inside the folder.

import { execFileSync } from 'node:child_process';
import { lstat, mkdir, readdir, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { DevError } from './errors.mjs';

/** Names Windows gives another meaning: devices, with or without an extension */
const DEVICE = /^(con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])\s*(\.|$)/i;
/** Separators, streams (a:b), wildcards and control characters, on any system */
// eslint-disable-next-line no-control-regex
const SPECIAL = /[\\:*?"<>|\u0000-\u001f\u007f]/;

/** Why a path may not be written, or `undefined` */
export function pathProblem(path) {
	const segments = path.split('/');
	const isBad = {
		'is not a relative path inside the folder': (name) => name === '' || name === '.' || name === '..',
		'has characters that are not allowed in a file name': (name) => SPECIAL.test(name) || !name.isWellFormed(),
		'ends a name with a dot or a space, which Windows drops': (name) => /[. ]$/.test(name),
		'uses the name of a Windows device': (name) => DEVICE.test(name),
		// .git, .npmrc, .vscode, node_modules: read or run by tools on the host
		'has a hidden file or node_modules in it': (name) => name.startsWith('.') || /^(node_modules|git~\d+|node_m~\d+)$/i.test(name),
	};
	return path.length > 1000 ? 'is too long' : Object.keys(isBad).find((reason) => segments.some(isBad[reason]));
}

const foldersOf = (path) => path.split('/').slice(0, -1).map((_name, index, names) => names.slice(0, index + 1).join('/'));
/** The same file for a file system that ignores case and Unicode form */
const identity = (path) => path.normalize('NFKC').toUpperCase().toLowerCase();

/** The build as path → content; throws when it may not be written */
export function checkBuild(entries) {
	const refuse = (path, reason) => {
		throw new DevError(`${JSON.stringify(path.slice(0, 200))} ${reason}`);
	};
	entries.forEach(({ path, content }) => {
		const problem = pathProblem(path) ?? (content === null ? 'is not a regular file (a link, for example)' : undefined);
		if (problem) {
			refuse(path, problem);
		}
	});
	const files = new Map();
	entries.forEach(({ path }) => files.has(identity(path)) ? refuse(path, 'is there twice for a file system that ignores case') : files.set(identity(path), path));
	entries.flatMap(({ path }) => foldersOf(path)).forEach((folder) => files.has(identity(folder)) && refuse(folder, 'is a file and a folder'));
	return new Map(entries.map(({ path, content }) => [path, content]));
}

/** A link on the way would lead the writes out of the folder. The container cannot make one; this is about the host's own. */
async function assertNoLinks(root, path) {
	const names = path.split('/');
	await Promise.all(names.map(async (_name, index) => {
		const part = names.slice(0, index + 1).join('/');
		if ((await lstat(join(root, part)).catch(() => null))?.isSymbolicLink()) {
			throw new DevError(`${part} is a link on this machine`);
		}
	}));
}

/** The files and folders below `folder`, deepest first; throws at a link */
async function existing(folder) {
	const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
	const nested = await Promise.all(entries.map(async (entry) => {
		if (entry.isSymbolicLink()) {
			throw new DevError(`${join(folder, entry.name)} is a link on this machine`);
		}
		const inside = entry.isDirectory() ? await existing(join(folder, entry.name)) : [];
		return [...inside.map((item) => ({ ...item, path: `${entry.name}/${item.path}` })), { path: entry.name, isFolder: entry.isDirectory() }];
	}));
	return nested.flat();
}

/** Only a git-ignored folder can be a target: an export never replaces source, which the host's tools run */
export function assertExportTarget(root, to) {
	const problem = pathProblem(to);
	if (problem) {
		throw new DevError(`export.to: ${to} ${problem}`);
	}
	try {
		execFileSync('git', ['check-ignore', '--quiet', '--', `${to}/file`], { cwd: root, stdio: 'ignore' });
	} catch {
		throw new DevError(`export.to: ${to} is not git-ignored. A build is only written to an ignored folder, never over source.`);
	}
}

/**
 * Makes the folder `to` equal to the build: writes what differs, deletes what is not in it.
 * @returns how many files it wrote or deleted
 */
export async function writeBuild(root, to, entries) {
	const files = checkBuild(entries);
	await assertNoLinks(root, to);
	const target = join(root, to);
	const present = await existing(target);
	const folders = new Set([...files.keys()].flatMap(foldersOf));
	// Compared as written: a name whose case changed is deleted first and then made again
	const stale = present.filter(({ path, isFolder }) => isFolder ? !folders.has(path) : !files.has(path));
	for (const { path, isFolder } of stale) {
		await (isFolder ? rmdir(join(target, path)) : rm(join(target, path)));
	}
	const written = await Promise.all([...files].map(async ([path, content]) => {
		const file = join(target, path);
		if ((await readFile(file).catch(() => null))?.equals(content)) {
			return 0;
		}
		await mkdir(dirname(file), { recursive: true });
		await writeFile(file, content);
		return 1;
	}));
	return stale.length + written.reduce((sum, count) => sum + count, 0);
}
