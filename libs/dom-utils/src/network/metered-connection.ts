import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { AbortableQueue } from '@telperion/js-utils/async-iterator/abortable-queue';

/**
 * Options of {@link meteredConnection}
 */
export interface MeteredConnectionOptions {
  /**
   * Ends the iteration when aborted, even while it waits for the next change
   */
  signal?: AbortSignal;
}

/**
 * The part of `NetworkInformation` read here; TypeScript's DOM types do not have it
 */
interface ConnectionInformation extends EventTarget {
  readonly type?: string;
  readonly saveData?: boolean;
}

/**
 * Iterates whether the visitor likely pays for their traffic with `for await`, from `navigator.connection`.
 *
 * - `true` on a cellular connection or with the browser's data saver on, `false` when the browser reports neither.
 * - `null` where the API is unavailable, and then the iteration ends: nothing is known, and no change will come.
 * - The first value is the current state, then each change of it follows. Only the latest state is kept while the
 *   loop body runs.
 * - Aborting `signal`, `break` and `return()` end it at once and remove the listener.
 *
 * It is a hint, not a guarantee. Only Chromium-based browsers have the API, and mostly those on mobile devices report
 * the kind of connection. A laptop on a phone's hotspot does not count as metered.
 *
 * Works in windows, workers and Service Workers.
 *
 * ```ts
 * import { meteredConnection } from '@telperion/dom-utils/network/metered-connection';
 *
 * for await (const metered of meteredConnection({ signal })) {
 *   video.preload = metered ? 'none' : 'auto';
 * }
 *
 * // RxJS
 * const metered$ = fromAbortable(signal => meteredConnection({ signal })); // @telperion/rx-utils/from-abortable
 * ```
 *
 * @param options The signal that ends the iteration
 * @returns An async generator of `true`, `false` or `null`
 */
export function meteredConnection({ signal }: MeteredConnectionOptions = {}): AsyncGenerator<boolean | null, void, undefined> {
  return abortableGenerator(signal, ended => {
    const connection = (globalThis.navigator as { connection?: ConnectionInformation } | undefined)?.connection;
    const queue = new AbortableQueue<boolean | null>({ signal: ended, latestOnly: true });
    const report = () => queue.push(isMetered(connection));

    connection?.addEventListener('change', report, { signal: ended });
    report();

    return distinctStates(queue);
  });
}

function isMetered(connection: ConnectionInformation | undefined): boolean | null {
  return connection ? connection.type === 'cellular' || connection.saveData === true : null;
}

/**
 * Leaves out a state equal to the one before: `change` also fires when only the speed changes. Ends after `null`
 */
async function* distinctStates(states: AsyncIterable<boolean | null>): AsyncGenerator<boolean | null, void, undefined> {
  let last: boolean | null | undefined;

  for await (const state of states) {
    if (state !== last) yield (last = state);

    if (state === null) return;
  }
}
