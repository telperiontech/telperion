import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { untilAborted } from '@telperion/js-utils/promise/until-aborted';

import { events } from '@telperion/dom-utils/event/event-iterator';

/**
 * Options of {@link mediaDevices}
 */
export interface MediaDevicesOptions {
  /**
   * Ends the iteration when aborted, even while it waits for the next change
   */
  signal?: AbortSignal;
}

/**
 * Iterates the media devices (cameras, microphones, speakers) with `for await`.
 *
 * - The first value is the current list from `navigator.mediaDevices.enumerateDevices()`.
 * - The list is read again on every `devicechange` event; changes during a read are folded into one more read.
 * - Aborting `signal`, `break` and `return()` end it at once and remove the listener.
 *
 * Before the user grants a permission, browsers report devices without ids or labels.
 *
 * ```ts
 * import { mediaDevices } from '@telperion/dom-utils/media/media-devices';
 *
 * for await (const devices of mediaDevices({ signal })) {
 *   render(devices.filter(device => device.kind === 'videoinput'));
 * }
 *
 * // RxJS
 * const devices$ = fromAbortable(signal => mediaDevices({ signal })); // @telperion/rx-utils/from-abortable
 * ```
 *
 * @param options The signal that ends the iteration
 * @returns An async generator of device lists
 */
export function mediaDevices({ signal }: MediaDevicesOptions = {}): AsyncGenerator<MediaDeviceInfo[], void, undefined> {
  return abortableGenerator(signal, async function* (ended) {
    const devices = navigator.mediaDevices;

    for await (const _ of startingNow(events(devices, 'devicechange', { signal: ended, latestOnly: true }))) {
      const list = await untilAborted(devices.enumerateDevices(), ended);

      if (!list) return;

      yield list.value;
    }
  });
}

/**
 * Yields once right away, then once per value of `then`
 */
async function* startingNow(then: AsyncIterable<unknown>): AsyncGenerator<unknown, void, undefined> {
  yield undefined;
  yield* then;
}
