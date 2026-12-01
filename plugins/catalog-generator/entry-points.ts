import { existsSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import type { EntryPoint } from './types';

const SOURCE = /\.tsx?$/;
const IGNORED = /(\.spec|\.test|\.stories|\.d)\.tsx?$|^index\.tsx?$/;

/**
 * Entries behind a `@telperion/x/*` → `libs/x/src/*` mapping: ts-builder-v2 publishes every source
 * file, so each folder with an `index.ts` and each root-level module is an import path.
 */
function expandWildcard(workspaceRoot: string, base: string, dir: string): EntryPoint[] {
	return readdirSync(join(workspaceRoot, dir), { withFileTypes: true })
		.flatMap((dirent): EntryPoint[] => {
			if (dirent.isDirectory()) {
				const index = ['index.ts', 'index.tsx'].find((name) => existsSync(join(workspaceRoot, dir, dirent.name, name)));

				return index ? [{ importPath: `${base}/${dirent.name}`, file: posix.join(dir, dirent.name, index) }] : [];
			}

			return SOURCE.test(dirent.name) && !IGNORED.test(dirent.name)
				? [{ importPath: `${base}/${dirent.name.replace(SOURCE, '')}`, file: posix.join(dir, dirent.name) }]
				: [];
		});
}

/** Import paths of a package from the workspace `tsconfig.base.json` paths, which mirror its published exports */
export function entryPoints(workspaceRoot: string, packageName: string, paths: Record<string, string[]>): EntryPoint[] {
	const own = Object.entries(paths).filter(([key]) => key === packageName || key.startsWith(`${packageName}/`));
	const all = own.flatMap(([key, [target]]): EntryPoint[] =>
		key.endsWith('/*')
			? expandWildcard(workspaceRoot, key.slice(0, -2), target.slice(0, -2))
			: SOURCE.test(target)
				? [{ importPath: key, file: target }]
				: [],
	);

	return [...new Map(all.map((entry) => [entry.importPath, entry])).values()].sort((a, b) => a.importPath.localeCompare(b.importPath));
}
