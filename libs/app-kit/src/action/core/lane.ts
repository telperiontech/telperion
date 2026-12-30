import { uniquify } from '@telperion/js-utils/array/uniquify';

import type { ActionStrategy } from '../action.types';

/**
 * The calls of one key. A call that is in none of the lists is over.
 */
export interface Lane<C> {
  /** The calls whose runs are going on */
  readonly running: readonly C[];
  /** Those of `running` whose work succeeded: only their `after` work is left */
  readonly worked: readonly C[];
  /** The calls to run once nothing is running, in order */
  readonly waiting: readonly C[];
  /** The calls that share the reply of the running one */
  readonly joined: readonly C[];
}

export type LaneChange<C> = (lane: Lane<C>) => Lane<C>;

/** Where each strategy puts an arriving call; the calls it leaves out are dropped */
const ARRIVAL: Record<ActionStrategy, <C>(lane: Lane<C>, call: C) => Partial<Lane<C>>> = {
  exhaust: ({ running }, call) => ({ running: [...running, call].slice(0, 1) }),
  switch: (_, call) => ({ running: [call] }),
  concat: ({ waiting }, call) => ({ waiting: [...waiting, call] }),
  merge: ({ running }, call) => ({ running: [...running, call] }),
  join: ({ running, joined }, call) => ({ running: [...running, call].slice(0, 1), joined: [...joined, call] }),
  trailing: (_, call) => ({ waiting: [call] }),
};

export function emptyLane<C>(): Lane<C> {
  return { running: [], worked: [], waiting: [], joined: [] };
}

/** A call arrives */
export function arrive<C>(strategy: ActionStrategy, call: C): LaneChange<C> {
  return changed(lane => ARRIVAL[strategy](lane, call));
}

/** The work of a running call succeeded */
export function finishWork<C>(call: C): LaneChange<C> {
  return changed(({ worked }) => ({ worked: [...worked, call] }));
}

/** A running call is over */
export function leave<C>(call: C): LaneChange<C> {
  return changed(({ running }) => ({ running: running.filter(other => other !== call) }));
}

/** Every call is dropped but the runs whose work succeeded, with those who share their reply */
export function stop<C>(): LaneChange<C> {
  return changed(({ running, worked }) => ({ running: running.filter(call => worked.includes(call)), waiting: [] }));
}

/** Every call of a lane, once */
export function callsOf<C>({ running, waiting, joined }: Lane<C>): readonly C[] {
  return uniquify([...running, ...waiting, ...joined]);
}

/** A change whose lane is then put in order: the next waiting call runs when nothing else does */
function changed<C>(change: (lane: Lane<C>) => Partial<Lane<C>>): LaneChange<C> {
  return lane => {
    const next = { ...lane, ...change(lane) };
    const free = next.running.length === 0 ? 1 : 0;
    const running = [...next.running, ...next.waiting.slice(0, free)];

    return {
      running,
      worked: next.worked.filter(call => running.includes(call)),
      waiting: next.waiting.slice(free),
      joined: next.joined.filter(() => running.length > 0),
    };
  };
}
