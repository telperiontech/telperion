import { readFile } from 'fs/promises';
import { join } from 'path';
import { parse } from 'dotenv';

import { ReferenceEnv } from './env-references';

/**
 * The variables `#{NAME}` references read: `process.env`, overridden by the workspace's `.env`,
 * overridden by the project's `.env`. Missing files count as empty. `process.env` itself is not
 * changed.
 */
export async function readCopyEnv(workspaceRoot: string, projectRoot: string): Promise<ReferenceEnv> {
  const files = await Promise.all([workspaceRoot, join(workspaceRoot, projectRoot)].map(directory => readEnvFile(join(directory, '.env'))));

  return Object.assign({}, process.env, ...files);
}

function readEnvFile(path: string): Promise<Record<string, string>> {
  return readFile(path, 'utf-8').then(
    content => parse(content),
    () => ({}),
  );
}
