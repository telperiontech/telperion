import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { firstParagraph } from './text';
import type { CatalogItem, GoCatalog } from './types';

const GO_SOURCE = /^(?!.*_test\.go$).*\.go$/;

/** `// Package x …` comment of a Go source file, without the comment markers */
function packageDoc(source: string): string {
	const lines = source.split(/\r?\n/);
	const clause = lines.findIndex((line) => /^package \w+/.test(line));
	const comment = lines.slice(0, clause).reverse();
	const end = comment.findIndex((line) => !line.startsWith('//'));
	const block = (end < 0 ? comment : comment.slice(0, end)).reverse();

	return block.map((line) => line.replace(/^\/\/ ?/, '')).join('\n');
}

/** Package doc of a Go package folder: from `doc.go` if present, else the first file that has one */
function folderDoc(dir: string): string {
	const files = readdirSync(dir).filter((name) => GO_SOURCE.test(name));
	const ordered = [...files.filter((name) => name === 'doc.go'), ...files.filter((name) => name !== 'doc.go')];

	return firstParagraph(ordered.map((name) => packageDoc(readFileSync(join(dir, name), 'utf8'))).find(Boolean) ?? '');
}

function packageFolders(root: string, dir = ''): string[] {
	const dirents = readdirSync(join(root, dir), { withFileTypes: true });
	const nested = dirents
		.filter((dirent) => dirent.isDirectory() && !dirent.name.startsWith('.') && dirent.name !== 'testdata')
		.flatMap((dirent) => packageFolders(root, posix.join(dir, dirent.name)));

	return dirents.some((dirent) => dirent.isFile() && GO_SOURCE.test(dirent.name)) ? [dir, ...nested] : nested;
}

/** Packages of a Go module under `libs/`, with their import paths and package docs */
export function goCatalog(workspaceRoot: string, libId: string): GoCatalog {
	const root = join(workspaceRoot, 'libs', libId);
	const module = /^module\s+(\S+)/m.exec(readFileSync(join(root, 'go.mod'), 'utf8'))?.[1] ?? libId;
	const packages: CatalogItem[] = packageFolders(root)
		.filter((dir) => dir)
		.sort()
		.map((dir) => ({ name: `${module}/${dir}`, summary: folderDoc(join(root, dir)) }));

	return { id: libId, module, summary: folderDoc(root), packages };
}
