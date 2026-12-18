import { ExecutorContext, logger } from '@nx/devkit';
import { tryCatch } from '@telperion/js-utils/promise/try-catch';
import { interrupted } from '@telperion/node-utils/signals';
import { watchFiles } from '@telperion/node-utils/watch';
import { catchError, EMPTY, filter, from, lastValueFrom, mergeMap, takeUntil } from 'rxjs';

import { readCopyEnv } from './copy-env';
import { CopyJob, CopyJobRunner } from './copy-job';
import { copyJobs } from './copy-jobs';
import { CopyExecutorSchema } from './schema';

export default async function runExecutor(options: CopyExecutorSchema, { root, projectName, projectGraph }: ExecutorContext) {
  const projectRoot = projectGraph.nodes[projectName!].data.root;
  const [error, jobs] = await tryCatch(
    readCopyEnv(root, projectRoot).then(env => copyJobs(options, { workspaceRoot: root, projectRoot, env })).then(copyAll),
  );

  if (error !== null) {
    logger.error(error);

    return { success: false };
  }

  if (options.watch) {
    await watchAndCopy(jobs);
  }

  return { success: true };
}

async function copyAll(jobs: CopyJob[]): Promise<CopyJob[]> {
  await Promise.all(jobs.map(job => CopyJobRunner.run(job)));

  return jobs;
}

/** Copies a job again whenever its source changes, until the process is interrupted */
function watchAndCopy(jobs: CopyJob[]): Promise<void> {
  logger.info('Started watching. Waiting for file changes');

  return lastValueFrom(
    watchFiles(
      jobs.map(({ source }) => source),
      path =>
        from(jobs.filter(job => CopyJobRunner.concerns(job, path))).pipe(
          mergeMap(job => CopyJobRunner.run(job)),
          catchError(error => {
            logger.error(error);

            return EMPTY;
          }),
        ),
    ).pipe(filter(() => false), takeUntil(interrupted())),
    { defaultValue: undefined },
  );
}
