import { readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { rootCategory, sourceRoots, type ApiModelConfig, type SourceRoot } from './config';

export type ModuleKind = 'base' | 'prototype' | 'static';

export interface ModuleFile {
	/** Module id without extension: `array/proto/difference`, or `<entry>/<path>` in a library with entry points */
	id: string;
	/** Workspace-relative source path */
	sourcePath: string;
	/** Where the module is imported from: `@telperion/js-utils/array/proto/difference`, `@telperion/ng-pack/forms` */
	importPath: string;
	/** Workspace-relative file `importPath` resolves to: the module itself, or its entry point's `index.ts` */
	barrelPath: string;
	/** `proto/` and `static/` modules patch a global with a base module's function */
	kind: ModuleKind;
	category: string;
	/** File name without extension: `difference` */
	baseName: string;
}

const IGNORED = /(\.spec|\.test|\.d|\.stories)\.tsx?$/;
/** Source modules: TypeScript, with or without JSX */
const SOURCE = /\.tsx?$/;

function walk(workspaceRoot: string, dir: string): string[] {
	return readdirSync(join(workspaceRoot, dir), { withFileTypes: true }).flatMap((dirent) => {
		const path = posix.join(dir, dirent.name);

		if (dirent.isDirectory()) return walk(workspaceRoot, path);

		return SOURCE.test(dirent.name) && !IGNORED.test(dirent.name) && dirent.name.replace(SOURCE, '') !== 'index' ? [path] : [];
	});
}

function toModuleFile(sourcePath: string, root: SourceRoot, config: ApiModelConfig): ModuleFile {
	const id = posix.join(root.prefix, posix.relative(root.dir, sourcePath).replace(SOURCE, ''));
	const segments = id.split('/');
	const baseName = segments[segments.length - 1];
	const folder = segments.length > 1 ? segments[segments.length - 2] : '';
	const kind: ModuleKind = folder === 'proto' ? 'prototype' : folder === 'static' ? 'static' : 'base';

	return {
		id,
		sourcePath,
		importPath: `${config.packageName}/${root.importSubpath(id)}`,
		barrelPath: root.barrel(sourcePath),
		kind,
		baseName,
		category: segments.length > 1 ? segments[0] : rootCategory(config),
	};
}

/** Every importable, non-barrel module of the library except the excluded ones, sorted by id */
export function listModuleFiles(config: ApiModelConfig): ModuleFile[] {
	const excluded = new Set(config.exclude);

	return sourceRoots(config)
		.flatMap((root) => walk(config.workspaceRoot, root.dir).map((path) => toModuleFile(path, root, config)))
		.filter((module) => !excluded.has(module.id))
		.sort((a, b) => a.id.localeCompare(b.id));
}
