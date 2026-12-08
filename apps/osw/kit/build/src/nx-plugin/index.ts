import { existsSync } from 'node:fs';
import { join, posix } from 'node:path';
import { createNodesFromFiles, readJsonFile, type CreateNodesV2, type ProjectConfiguration } from '@nx/devkit';
import { docsRemoteTargets } from './docs-remote-targets';
import { LabTargets } from './lab-targets';

/** Generator script locations, first match wins */
const MODEL_SCRIPTS = ['scripts/generate-docs-model.ts', 'scripts/generate-docs-model/main.ts'];

/** Lab page entries (`@osw/lab`), first match wins */
const LAB_ENTRIES = ['src/lab/main.ts', 'src/lab/main.tsx'];

/** The lab's Service Worker, built apart for builders that do not bundle it (`lab:angular`) */
const LAB_SERVERS = ['src/lab/server/service-worker.ts'];

/**
 * Infers the serve/build/generate-model targets of every osw docs remote: a project
 * tagged `type:docs-app`, and `build/lab` for those with a lab page (built by webpack, or by
 * Angular's builder when tagged `lab:angular`). Registered in nx.json;
 * project.json targets are merged over these.
 */
export const createNodesV2: CreateNodesV2 = [
	'**/project.json',
	(files, options, context) =>
		createNodesFromFiles(
			(file, _options, { workspaceRoot }) => {
				const project = readJsonFile<ProjectConfiguration>(join(workspaceRoot, file));

				if (!project.name || !project.tags?.includes('type:docs-app')) return {};

				const root = posix.dirname(file.replace(/\\/g, '/'));
				const existing = (paths: string[]) => paths.map((path) => `${root}/${path}`).find((path) => existsSync(join(workspaceRoot, path)));
				const targets = docsRemoteTargets({
					name: project.name,
					root,
					modelScript: existing(MODEL_SCRIPTS),
					labMain: existing(LAB_ENTRIES),
					labBuilder: LabTargets.builderOf(project.tags ?? []),
					labServer: existing(LAB_SERVERS),
				});

				return { projects: { [root]: { targets } } };
			},
			files,
			options,
			context,
		),
];
