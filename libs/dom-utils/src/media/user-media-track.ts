import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { untilAborted } from '@telperion/js-utils/promise/until-aborted';

import { events } from '@telperion/dom-utils/event/event-iterator';

/**
 * Constraints of exactly one kind of track, so `getUserMedia` returns one track
 */
export type UserMediaTrackConstraints =
  | { audio: true | MediaTrackConstraints; video?: false }
  | { video: true | MediaTrackConstraints; audio?: false };

/**
 * Options of {@link userMediaTrack}
 */
export interface UserMediaTrackOptions {
  /**
   * Stops the track and ends the iteration when aborted
   */
  signal?: AbortSignal;
}

/**
 * Opens a camera or microphone track for as long as the iteration runs.
 *
 * - Yields the track once, then waits until it ends: the device is unplugged, the permission is revoked,
 *   or the browser ends it otherwise.
 * - Aborting `signal`, `break` and `return()` stop the track (`track.stop()`) and end the iteration.
 *   An abort while the permission prompt is open stops the track as soon as it arrives.
 * - When the user denies the permission (or no device matches), the first `next()` rejects with the
 *   error of `getUserMedia` (e.g. `NotAllowedError`, `OverconstrainedError`).
 *
 * ```ts
 * import { userMediaTrack } from '@telperion/dom-utils/media/user-media-track';
 *
 * for await (const track of userMediaTrack({ video: { deviceId: { exact: cameraId } } }, { signal })) {
 *   video.srcObject = new MediaStream([track]);
 * }
 * // here the track has ended or was stopped
 * ```
 *
 * @param constraints Constraints of one kind: `audio` or `video`
 * @param options The signal that stops the track
 * @returns An async generator that yields the track once
 */
export function userMediaTrack(constraints: UserMediaTrackConstraints, { signal }: UserMediaTrackOptions = {}): AsyncGenerator<MediaStreamTrack, void, undefined> {
  return abortableGenerator(signal, async function* (ended) {
    const request = navigator.mediaDevices.getUserMedia(constraints).then(stream => stream.getTracks()[0]!);
    const opened = await untilAborted(request, ended);

    if (!opened) {
      // Aborted during the permission prompt: the track that arrives later is not wanted
      request.then(track => track.stop(), () => undefined);

      return;
    }

    // Stopped at once when the iteration ends, even while the loop body runs
    ended.addEventListener('abort', () => opened.value.stop(), { once: true });

    yield opened.value;
    await events(opened.value, 'ended', { signal: ended }).next();
  });
}
