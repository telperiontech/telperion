import { resolve } from 'node:path';

import * as globWatcher from 'glob-watcher';
import { concatMap, debounceTime, defer, finalize, fromEvent, groupBy, merge, mergeMap, type Observable, type ObservableInput } from 'rxjs';

/**
 * glob-watcher's function. An ES import (Node's ESM loader, bundlers, `esModuleInterop`) sees the CommonJS
 * `module.exports` as `default`; a plain `require` without interop (how Nx runs workspace executors from their
 * TypeScript sources) sees the function itself
 */
const watch: globWatcher.GlobWatch = (globWatcher as { default?: globWatcher.GlobWatch }).default ?? (globWatcher as unknown as globWatcher.GlobWatch);

/** Options of {@link watchFiles} */
export interface WatchFilesOptions {
  /** The directory relative globs are read from; the current directory by default */
  readonly cwd?: string;
  /**
   * How long a file must stay unchanged before it is handled, in milliseconds
   *
   * @default 100
   */
  readonly debounce?: number;
}

/**
 * #### Watch Files
 *
 * Watches `globs` and runs `handle` for every file that is added or changed, as an Observable (`rxjs` 7, and
 * `glob-watcher` for the watching). The watcher starts on subscription and is closed on unsubscribe.
 *
 * Changes of one file are handled one at a time: a change that comes in while the file's previous run is still
 * going waits for it, and quick bursts (editors that save by writing a temporary file and renaming it) are folded
 * into one run. Different files are handled independently, at the same time.
 *
 * ```typescript
 * import { interrupted } from '@telperion/node-utils/signals';
 * import { watchFiles } from '@telperion/node-utils/watch';
 * import { copyFile } from 'node:fs/promises';
 * import { basename, join } from 'node:path';
 * import { takeUntil } from 'rxjs';
 *
 * watchFiles(['assets/*.svg'], path => copyFile(path, join('dist', basename(path))), { cwd: projectRoot })
 *   .pipe(takeUntil(interrupted()))
 *   .subscribe();
 * ```
 *
 * @param globs The files to watch; backslashes count as path separators
 * @param handle Runs for an added or changed file, with its absolute path
 * @param options `cwd` and `debounce`
 * @returns The values of every run, as they come
 */
export function watchFiles<T>(
  globs: readonly string[],
  handle: (path: string) => ObservableInput<T>,
  { cwd = process.cwd(), debounce = 100 }: WatchFilesOptions = {},
): Observable<T> {
  return defer(() => {
    // chokidar reads globs with forward slashes only
    const watcher = watch(
      globs.map(glob => glob.replace(/\\/g, '/')),
      { cwd },
    );
    const changes = (event: 'add' | 'change'): Observable<string> => fromEvent(watcher, event, (path: string) => path);

    return merge(changes('add'), changes('change')).pipe(
      groupBy(path => resolve(cwd, path)),
      mergeMap(changes$ => changes$.pipe(debounceTime(debounce), concatMap(() => handle(changes$.key)))),
      finalize(() => watcher.close()),
    );
  });
}
