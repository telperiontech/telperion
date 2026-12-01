import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readJson } from './workspace';
import type { CatalogItem } from './types';

interface ExecutorsJson {
	executors: Record<string, { description?: string; hidden?: boolean }>;
}

/** Nx executors a library declares in its `executors.json` */
export function nxExecutors(workspaceRoot: string, libId: string): CatalogItem[] {
	const path = join(workspaceRoot, 'libs', libId, 'executors.json');

	if (!existsSync(path)) return [];

	return Object.entries(readJson<ExecutorsJson>(path).executors)
		.filter(([, executor]) => !executor.hidden)
		.map(([name, executor]) => ({ name, summary: executor.description ?? '' }))
		.sort((a, b) => a.name.localeCompare(b.name));
}
