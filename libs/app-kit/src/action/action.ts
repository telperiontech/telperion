import { oneByOne } from '@telperion/rx-utils/operators/one-by-one';
import {
  distinctUntilChanged,
  EMPTY,
  filter,
  map,
  merge,
  mergeMap,
  ReplaySubject,
  scan,
  startWith,
  Subject,
  takeUntil,
  takeWhile,
} from 'rxjs';

import { isActionFailure, isActionSuccess } from './action-result';
import { type ActionEvent, initialActionState, reduceActionState } from './core/action-state';
import type { Action, ActionOptions, ActionState, ActionWork } from './action.types';
import { Call } from './core/call';
import { type Command, initialStep, reduceLanes, type Step } from './core/lanes';
import { doAfter, doWork } from './core/run-call';

/**
 * Creates an action: work that can be started from several places, has one rule for overlapping
 * starts (the `strategy`), and whose state anyone can follow.
 *
 * It starts at once: `runs` is followed from the call on, until `dispose()`. An action without
 * `runs` holds nothing while no run is going on, so one that is no longer used needs no `dispose()`.
 *
 * @example
 * ```ts
 * // A double click sends one request; the list is new when the button is free again
 * const remove = action((id: string, { signal }) => api.delete(`/members/${id}`, { signal }), {
 *   after: () => members.reload(),
 * });
 *
 * remove.run('42');
 * remove.state.subscribe(({ pending, error }) => render({ pending, error }));
 *
 * // One report per month at a time; whoever asks meanwhile gets the same one
 * const report = action((month: string, { signal }) => buildReport(month, signal), {
 *   strategy: 'join',
 *   by: month => month,
 * });
 *
 * const january = await report.call('2026-01');
 *
 * // Every minute, but never twice at once; a failure does not end it
 * const cleanup = action(() => deleteExpired(), { runs: timer(0, 60_000) });
 *
 * cleanup.failed.subscribe(error => logger.error(error));
 * ```
 *
 * @param work Does one run: gets the input and an `AbortSignal`, returns a Promise or an Observable
 * @param options The strategy, its key, what follows a success and a stream of inputs
 */
export function action<Input = void, Result = unknown>(
  work: ActionWork<Input, Result>,
  options: ActionOptions<Input, Result> = {},
): Action<Input, Result> {
  const { strategy = 'exhaust', by = () => null, after = () => EMPTY, runs = EMPTY } = options;
  const commands$ = new Subject<Command<Input, Result>>();
  const steps$ = new Subject<Step<Input, Result>>();
  // Both end once the action is disposed and its last run settled, and keep nothing but the last state
  const state$ = new ReplaySubject<ActionState<Input, Result>>(1);
  const events$ = new Subject<ActionEvent<Input, Result>>();
  const live$ = steps$.pipe(takeWhile(({ closed, lanes }) => !closed || lanes.size > 0, true));

  // In the order a step is told: the state, its events, the replies, and only then new work
  live$.pipe(
    scan((state, { events }) => events.reduce(reduceActionState, state), initialActionState<Input, Result>()),
    startWith(initialActionState<Input, Result>()),
    distinctUntilChanged(),
  ).subscribe(state$);
  live$.pipe(mergeMap(({ events }) => events)).subscribe(events$);
  steps$.subscribe(({ ended, result }) => ended.forEach(call => call.end(result)));
  steps$.pipe(
    mergeMap(({ command, started }) => merge(
      ...started.map(call => doWork(work, call)),
      command.type === 'worked' ? doAfter(after, command.call, command.success) : EMPTY,
    )),
  ).subscribe(command => commands$.next(command));

  commands$.pipe(
    // One command at a time: one given while another is handled (by a subscriber, or by work that ends at once) waits
    oneByOne(),
    scan(reduceLanes<Input, Result>(strategy), initialStep<Input, Result>()),
  ).subscribe(steps$);

  const enter = (input: Input): Call<Input, Result> => {
    const call = new Call<Input, Result>(input, by(input));

    commands$.next({ type: 'call', call });

    return call;
  };
  const run = (input: Input): void => void enter(input);
  const settled = events$.pipe(
    filter(event => event.type === 'settle'),
    map(({ result }) => result),
  );

  runs.pipe(takeUntil(steps$.pipe(filter(({ closed }) => closed)))).subscribe(run);

  return {
    run,
    call: async input => enter(input).answer(),
    cancel: () => commands$.next({ type: 'cancel' }),
    reset: () => commands$.next({ type: 'reset' }),
    dispose: () => commands$.next({ type: 'close' }),
    state: state$.asObservable(),
    started: events$.pipe(
      filter(event => event.type === 'start'),
      map(({ input }) => input),
    ),
    succeeded: settled.pipe(
      filter(isActionSuccess),
      map(({ value }): Result => value),
    ),
    failed: settled.pipe(
      filter(isActionFailure),
      map(({ error }): unknown => error),
    ),
    settled,
  };
}
