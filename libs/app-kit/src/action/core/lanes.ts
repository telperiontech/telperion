import { difference } from '@telperion/js-utils/array/difference';

import type { ActionEvent } from './action-state';
import type { ActionResult, ActionStrategy, ActionSuccess } from '../action.types';
import type { Call } from './call';
import { arrive, callsOf, emptyLane, finishWork, type Lane, type LaneChange, leave, stop } from './lane';

/**
 * What an action is told: by its user (`call`, `cancel`, `reset`, `close`) and by its runs (`worked`, `settled`)
 */
export type Command<Input, Result> =
  | { readonly type: 'call'; readonly call: Call<Input, Result> }
  | { readonly type: 'worked'; readonly call: Call<Input, Result>; readonly success: ActionSuccess<Input, Result> }
  | { readonly type: 'settled'; readonly call: Call<Input, Result>; readonly result: ActionResult<Input, Result> }
  | { readonly type: 'cancel' | 'reset' | 'close' };

/** The lane of each key that has calls */
type Lanes<C> = ReadonlyMap<unknown, Lane<C>>;

/**
 * Where the calls of an action are after a command, and what the command changed
 */
export interface Step<Input, Result> {
  readonly command: Command<Input, Result>;
  readonly lanes: Lanes<Call<Input, Result>>;
  /** Whether the action was disposed */
  readonly closed: boolean;
  /** The calls whose runs start now */
  readonly started: readonly Call<Input, Result>[];
  /** The calls that are over now */
  readonly ended: readonly Call<Input, Result>[];
  /** How the run of `ended` ended; `null` when they were dropped */
  readonly result: ActionResult<Input, Result> | null;
  /** What it means for the action's state */
  readonly events: readonly ActionEvent<Input, Result>[];
}

export function initialStep<Input, Result>(): Step<Input, Result> {
  return { command: { type: 'reset' }, lanes: new Map(), closed: false, started: [], ended: [], result: null, events: [] };
}

/**
 * Folds one command into the lanes. What starts and what is over is the difference between the
 * lanes it touches before and after.
 */
export function reduceLanes<Input, Result>(strategy: ActionStrategy) {
  return (previous: Step<Input, Result>, command: Command<Input, Result>): Step<Input, Result> => {
    const arrived = command.type === 'call' ? [command.call] : [];
    const result = command.type === 'settled' ? command.result : null;
    const keys = 'call' in command ? [command.call.key] : [...previous.lanes.keys()];
    const before = lanesOf(previous.lanes, keys);
    const after = before.map(changeOf(strategy, previous.closed, command));
    const ranBefore = new Set(before.flatMap(({ running }) => running));
    const ended = difference([...arrived, ...before.flatMap(callsOf)], after.flatMap(callsOf));
    const started = difference(after.flatMap(({ running }) => running), ranBefore);

    return {
      command,
      lanes: withLanes(previous.lanes, keys, after),
      closed: previous.closed || command.type === 'close',
      started,
      ended,
      result,
      events: [
        ...ended.filter(call => ranBefore.has(call)).map(({ input }): ActionEvent<Input, Result> => (
          result ? { type: 'settle', result } : { type: 'drop', input }
        )),
        ...started.map(({ input }): ActionEvent<Input, Result> => ({ type: 'start', input })),
        ...(command.type === 'reset' ? [{ type: 'reset' as const }] : []),
      ],
    };
  };
}

/** What a command does to each lane it touches */
function changeOf<Input, Result>(
  strategy: ActionStrategy,
  closed: boolean,
  command: Command<Input, Result>,
): LaneChange<Call<Input, Result>> {
  switch (command.type) {
    case 'call':
      return closed ? lane => lane : arrive(strategy, command.call);
    case 'worked':
      return finishWork(command.call);
    case 'settled':
      return leave(command.call);
    case 'cancel':
    case 'close':
      return stop();
    case 'reset':
      return lane => lane;
  }
}

function lanesOf<C>(lanes: Lanes<C>, keys: readonly unknown[]): readonly Lane<C>[] {
  return keys.map(key => lanes.get(key) ?? emptyLane<C>());
}

/** The lanes with those of `keys` replaced; a lane left without calls is removed */
function withLanes<C>(lanes: Lanes<C>, keys: readonly unknown[], changed: readonly Lane<C>[]): Lanes<C> {
  const next = new Map([...lanes, ...keys.map((key, at) => [key, changed[at]] as const)]);

  return new Map([...next].filter(([, { running }]) => running.length > 0));
}
