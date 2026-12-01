import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';

export interface GeneratedFile {
	/** Workspace-relative path */
	path: string;
	content: string;
}

const START = '<!-- catalog:start -->';
const END = '<!-- catalog:end -->';

/** Reads a file with LF line endings, or '' when missing, so a CRLF checkout compares equal */
export const readText = (path: string) => (existsSync(path) ? readFileSync(path, 'utf8').replace(/\r\n/g, '\n') : '');

/** Replaces the block between the catalog markers of a hand-written file */
export function withCatalog(text: string, catalog: string): string {
	const start = text.indexOf(START);
	const end = text.indexOf(END);

	if (start < 0 || end < start) throw new Error(`Missing ${START} … ${END} markers`);

	return `${text.slice(0, start + START.length)}\n${catalog}\n${text.slice(end)}`;
}

/**
 * Paths that differ from the generated files, plus stale files of the generated folder.
 * Writes and deletes them unless `check` is set.
 */
export function syncFiles(workspaceRoot: string, files: GeneratedFile[], generatedDir: string, check: boolean): string[] {
	const wanted = new Set(files.map((file) => file.path));
	const changed = files.filter((file) => readText(join(workspaceRoot, file.path)) !== file.content);
	const stale = existsSync(join(workspaceRoot, generatedDir))
		? readdirSync(join(workspaceRoot, generatedDir))
				.map((name) => posix.join(generatedDir, name))
				.filter((path) => !wanted.has(path))
		: [];

	if (!check) {
		changed.forEach((file) => {
			mkdirSync(dirname(join(workspaceRoot, file.path)), { recursive: true });
			writeFileSync(join(workspaceRoot, file.path), file.content);
		});
		stale.forEach((path) => rmSync(join(workspaceRoot, path)));
	}

	return [...changed.map((file) => file.path), ...stale.map((path) => `${path} (stale)`)];
}
