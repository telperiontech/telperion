import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import * as ts from 'typescript';
import { entryPoints } from './entry-points';
import { readmeSummary } from './readme';
import type { Library } from './types';

interface PackageJson {
	name?: string;
	private?: boolean;
	description?: string;
	keywords?: string[];
}

export const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

/** Parsed `tsconfig.base.json`: its compiler options and `paths` drive both entry discovery and the program */
export function readBaseConfig(workspaceRoot: string): ts.ParsedCommandLine {
	const { config, error } = ts.readConfigFile(join(workspaceRoot, 'tsconfig.base.json'), ts.sys.readFile);

	if (error) throw new Error(ts.flattenDiagnosticMessageText(error.messageText, '\n'));

	return ts.parseJsonConfigFileContent({ ...config, files: [], include: [] }, ts.sys, workspaceRoot);
}

/** Folders of `libs/` that hold a `go.mod` */
export const goModules = (workspaceRoot: string) =>
	readdirSync(join(workspaceRoot, 'libs')).filter((id) => existsSync(join(workspaceRoot, 'libs', id, 'go.mod')));

/** Every public `@telperion/*` package under `libs/`, sorted by name */
export function readLibraries(workspaceRoot: string, paths: Record<string, string[]>): Library[] {
	return readdirSync(join(workspaceRoot, 'libs'))
		.filter((id) => existsSync(join(workspaceRoot, 'libs', id, 'package.json')))
		.map((id) => ({ id, manifest: readJson<PackageJson>(join(workspaceRoot, 'libs', id, 'package.json')) }))
		.filter(({ manifest }) => manifest.name?.startsWith('@telperion/') && !manifest.private)
		.map(({ id, manifest }) => ({
			id,
			name: manifest.name!,
			summary: manifest.description || readmeSummary(workspaceRoot, posix.join('libs', id)),
			keywords: manifest.keywords ?? [],
			entryPoints: entryPoints(workspaceRoot, manifest.name!, paths),
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
}
