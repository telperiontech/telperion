import { resolve } from 'path';
import { arrayize } from '@telperion/js-utils/array/arrayize';
import { glob } from 'glob';
//@ts-expect-error regex-parser has no types
import * as regexParser from 'regex-parser';

import { CopyJob } from './copy-job';
import { ReferenceEnv, substituteEnvReferences } from './env-references';
import { resizeTargets } from './resize-targets';
import { CopyExecutorSchema, Input } from './schema';

/**
 * Where the copy executor runs: paths that start with `.` or `/` are read from the project root,
 * other paths from the workspace root
 */
export interface CopyLocation {
  readonly workspaceRoot: string;
  readonly projectRoot: string;
  readonly env: ReferenceEnv;
}

/**
 * Resolves the executor's inputs into one job per matched file or directory
 */
export async function copyJobs({ input, output }: CopyExecutorSchema, location: CopyLocation): Promise<CopyJob[]> {
  const jobs = await Promise.all(arrayize(input).map(item => jobsOf(asInput(item), output, location)));

  return jobs.flat();
}

/** A plain glob is an input with only a path */
function asInput(item: string | Input): Input {
  return typeof item === 'string' ? { path: item } : item;
}

async function jobsOf({ path, output, replace = {}, resize }: Input, baseOutput: string | undefined, location: CopyLocation): Promise<CopyJob[]> {
  const sources = await glob(projectPath(path, location), { cwd: location.workspaceRoot, absolute: true });
  const job = {
    output: resolve(location.workspaceRoot, projectPath(output ?? baseOutput ?? missingOutput(path), location)),
    replacements: Object.entries(replace).map(([find, value]) => [regexParser(find) as RegExp, substituteEnvReferences(value, location.env)] as const),
    resize: resizeTargets(resize),
  };

  return sources.map(source => ({ ...job, source }));
}

function missingOutput(path: string): never {
  throw new Error(`No output for "${path}": set the executor's "output" or the input's "output"`);
}

/** Prepends the project root to paths that start with `.` or `/` */
function projectPath(path: string, { projectRoot }: CopyLocation): string {
  return /^[/.]/.test(path) ? `${projectRoot}/${path.replace(/^\.?\//, '')}` : path;
}
