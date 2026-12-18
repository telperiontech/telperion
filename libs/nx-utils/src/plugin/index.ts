import { join, posix } from 'node:path';
import { createNodesFromFiles, readJsonFile, type CreateNodesV2, type ProjectConfiguration } from '@nx/devkit';

import { publishPluginOptions, type PublishPluginOptions } from './options';
import { publishedPackage } from './published-package';
import { publishTargets } from './publish-targets';

export type { PublishPluginOptions } from './options';
export { publishTargets, type PublishedPackage } from './publish-targets';

/**
 * Infers the publish chain (`publish`, `publish/prepare`, `publish/prepare/copy`,
 * `publish/prepare/fill-package-json`, `publish/verify-exports`, `publish/verify-file-names`,
 * `publish/to-npm`) of every project tagged as an npm package that has a package.json.
 * Register it in nx.json; project.json targets are merged over the inferred ones.
 */
export const createNodesV2: CreateNodesV2<PublishPluginOptions> = [
  '**/project.json',
  (files, options, context) =>
    createNodesFromFiles(
      (file, rawOptions, { workspaceRoot }) => {
        const settings = publishPluginOptions(rawOptions);
        const root = posix.dirname(file.replace(/\\/g, '/'));
        const project = readJsonFile<ProjectConfiguration>(join(workspaceRoot, file));
        const packages = [publishedPackage(project, root, settings, workspaceRoot)].filter(pkg => pkg !== undefined);

        return {
          projects: Object.fromEntries(packages.map(pkg => [root, { targets: publishTargets(pkg, settings.buildTarget) }])),
        };
      },
      files,
      options,
      context,
    ),
];
