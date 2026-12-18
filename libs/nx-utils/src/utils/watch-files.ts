import { resolve } from 'path';
import { debounceTime, finalize, fromEvent, groupBy, merge, mergeMap, Observable, defer, concatMap, ObservableInput } from 'rxjs';
import * as watch from 'glob-watcher';

/**
 * Options of {@link watchFiles}
 */
export interface WatchFilesOptions {
  /** The directory relative globs are read from; the current directory by default */
  readonly cwd?: string;
  /** How long a file must stay unchanged before it is handled, in milliseconds */
  readonly debounce?: number;
}

/**
 * Watches `globs` and runs `handle` for every file that is added or changed
 *
 * Changes of one file are handled one at a time: a change that comes in while the file's previous
 * run is still going waits for it, and quick bursts (editors that save by writing a temporary file
 * and renaming it) are folded into one run. Different files are handled independently. The watcher
 * is closed on unsubscribe.
 *
 * @returns The values of every run, as they come
 */
export function watchFiles<T>(globs: readonly string[], handle: (path: string) => ObservableInput<T>, { cwd, debounce = 100 }: WatchFilesOptions = {}): Observable<T> {
  return defer(() => {
    // chokidar reads globs with forward slashes only
    const watcher = watch(globs.map(glob => glob.replace(/\\/g, '/')), { cwd });

    return merge(fromEvent(watcher, 'add', (path: string) => path), fromEvent(watcher, 'change', (path: string) => path)).pipe(
      groupBy(path => resolve(cwd ?? '', path)),
      mergeMap(changes$ => changes$.pipe(debounceTime(debounce), concatMap(() => handle(changes$.key)))),
      finalize(() => watcher.close()),
    );
  });
}
