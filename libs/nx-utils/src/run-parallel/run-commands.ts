import type { ProcessLine } from '@telperion/node-utils/child-process';
import { connect, endWith, first, ignoreElements, map, merge, mergeMap, Observable, of, scan, startWith, takeWhile, tap } from 'rxjs';

import { shellLines } from '../utils/shell-command';
import { ParallelCommand } from './parallel-command';

/** What a running command line is doing */
type CommandState = 'running' | 'ready' | 'exited';

/** Emitted once every entry is ready */
export const ALL_READY = 'all-ready';

/**
 * Runs the entries one after another: every command line of an entry starts at the same time, and
 * the next entry starts once all of them are ready. Emits {@link ALL_READY} when the last entry is
 * ready, and completes when every command has exited.
 *
 * Errors when a command exits with a code other than 0, or exits before it was ready; every
 * command still running is stopped then, as on unsubscribe.
 */
export function runCommands(entries: readonly ParallelCommand[], log: (output: ProcessLine) => void): Observable<typeof ALL_READY> {
  return entries.reduceRight<Observable<typeof ALL_READY>>((next$, entry) => runEntry(entry, next$, log), of(ALL_READY));
}

function runEntry(entry: ParallelCommand, next$: Observable<typeof ALL_READY>, log: (output: ProcessLine) => void): Observable<typeof ALL_READY> {
  const states$ = merge(...entry.commands.map((command, index) => commandStates(command, entry, log).pipe(map(state => ({ command, index, state })))));

  return states$.pipe(
    connect(shared$ =>
      merge(
        shared$.pipe(ignoreElements()),
        shared$.pipe(
          scan((ready, { command, index, state }) => {
            if (state === 'exited' && !ready.has(index)) {
              throw new Error(`Command exited before it was ready: ${command}`);
            }

            return state === 'ready' ? new Set([...ready, index]) : ready;
          }, new Set<number>()),
          first(ready => ready.size === entry.commands.length),
          mergeMap(() => next$),
        ),
      ),
    ),
  );
}

function commandStates(command: string, { cwd, readyWhen, stopWhenReady }: ParallelCommand, log: (output: ProcessLine) => void): Observable<CommandState> {
  return shellLines(command, { cwd }).pipe(
    tap(log),
    map(({ text }) => readyWhen.some(signal => text.includes(signal))),
    // A command without readyWhen is ready as soon as it starts
    startWith(readyWhen.length === 0),
    map((ready): CommandState => (ready ? 'ready' : 'running')),
    takeWhile(state => !(stopWhenReady && state === 'ready'), true),
    endWith<CommandState>('exited'),
  );
}
