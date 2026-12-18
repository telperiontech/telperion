import { watch } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

import { debounceTime, filter, Observable, of, startWith } from 'rxjs';

import { log } from './log';
import { projectPath, type ResolvedOptions } from './options';

/** Quiet time after the last change before a rebuild starts (editors save in bursts). */
export const WATCH_DEBOUNCE_MS = 100;

type WatchOptions = Pick<ResolvedOptions, 'workspaceRoot' | 'projectRoot' | 'outputPath'>;

function isInside(dir: string, path: string): boolean {
  const rel = relative(dir, path);

  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/** Absolute paths of files that change under the project root, except the build output. */
export function projectChanges(opts: WatchOptions): Observable<string> {
  const root = projectPath(opts, '.');

  return new Observable<string>((subscriber) => {
    const watcher = watch(root, { recursive: true }, (_event, file) => subscriber.next(resolve(root, String(file ?? ''))));

    watcher.on('error', (err) => subscriber.error(err));
    log.info(`watching ${log.path(opts.workspaceRoot, root)} for changes`);

    return () => watcher.close();
  }).pipe(filter((path) => !isInside(opts.outputPath, path)));
}

/**
 * When to build: once, or in watch mode once and then after every burst of changes. A single
 * build is a stream with one trigger, so both modes run the same build.
 */
export function buildTriggers(
  opts: WatchOptions & Pick<ResolvedOptions, 'watch'>,
  changes: (opts: WatchOptions) => Observable<unknown> = projectChanges,
): Observable<unknown> {
  return opts.watch ? changes(opts).pipe(debounceTime(WATCH_DEBOUNCE_MS), startWith(null)) : of(null);
}
