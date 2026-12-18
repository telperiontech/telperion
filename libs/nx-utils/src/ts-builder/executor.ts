import type { Executor } from '@nx/devkit';
import { makeAsyncIterator } from '@telperion/rx-utils/to-async-iteratable';
import { catchError, concatMap, defer, from, type Observable, of, switchMap } from 'rxjs';

import { build } from './build';
import { log } from './log';
import type { TsBuilderExecutorSchema } from './schema';
import { prepareBuild } from './setup';
import { buildTriggers } from './watch';

type BuildResult = { success: boolean };

/** A failed step logs its error and becomes a failed result. */
function failure(err: unknown): Observable<BuildResult> {
  log.error(err);

  return of({ success: false });
}

/**
 * Builds the library once per trigger: once, or in watch mode again after every change. A failed
 * build is a failed result, not the end of the stream, so watch mode keeps going. Nx reads the
 * results as an async iterable; the last one decides a one-off run.
 */
const runExecutor: Executor<TsBuilderExecutorSchema> = (options, context) =>
  makeAsyncIterator(
    from(prepareBuild(options, context)).pipe(
      switchMap((setup) =>
        buildTriggers(setup.opts).pipe(concatMap(() => defer(() => build(setup)).pipe(catchError(failure)))),
      ),
      catchError(failure),
    ),
  );

export default runExecutor;
