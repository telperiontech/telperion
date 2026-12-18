import { existsSync } from 'node:fs';
import { join, posix } from 'node:path';
import type { ProjectConfiguration } from '@nx/devkit';

import type { PublishPluginOptions } from './options';
import type { PublishedPackage } from './publish-targets';

/**
 * Reads what the publish targets need from a project's project.json and the files next to it.
 * Returns nothing for a project that is not tagged as an npm package or has no package.json.
 */
export function publishedPackage(
  project: ProjectConfiguration,
  root: string,
  { tag, buildTarget, files }: Required<PublishPluginOptions>,
  workspaceRoot: string,
): PublishedPackage | undefined {
  const exists = (path: string) => existsSync(join(workspaceRoot, path));
  const selected = Boolean(project.name) && (project.tags ?? []).includes(tag) && exists(posix.join(root, 'package.json'));

  return selected
    ? {
        name: project.name as string,
        outputPath: project.targets?.[buildTarget]?.options?.outputPath ?? posix.join('dist', root),
        files: files.map(file => posix.join(root, file)).filter(exists),
      }
    : undefined;
}
