import { linkedAbortController } from '@telperion/js-utils/abort-signal/linked-abort-controller';
import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { never } from '@telperion/js-utils/promise/never';
import { untilAborted } from '@telperion/js-utils/promise/until-aborted';

import { events } from '@telperion/dom-utils/event/event-iterator';

/**
 * The tracks of a screen capture, as {@link displayMediaTracks} yields them
 */
export interface DisplayMediaTracks {
  /**
   * The picture of the shared screen, window or tab
   */
  video: MediaStreamTrack;

  /**
   * The sound shared with it: `null` when none was asked for, the browser or the picked surface gives none,
   * the user left it unticked, or it has ended
   */
  audio: MediaStreamTrack | null;
}

/**
 * Options of {@link displayMediaTracks}
 */
export interface DisplayMediaTracksOptions {
  /**
   * Stops every track of the capture and ends the iteration when aborted
   */
  signal?: AbortSignal;
}

/**
 * Whether this browser can capture a screen, window or tab (`getDisplayMedia`). Phone browsers cannot:
 * hide the share button there.
 *
 * ```ts
 * import { displayMediaSupported } from '@telperion/dom-utils/media/display-media-tracks';
 *
 * shareButton.hidden = !displayMediaSupported();
 * ```
 *
 * @returns `true` where `navigator.mediaDevices.getDisplayMedia` exists
 */
export function displayMediaSupported(): boolean {
  return !!globalThis.navigator?.mediaDevices?.getDisplayMedia;
}

/**
 * Captures a screen, window or tab the user picks, for as long as the iteration runs.
 *
 * - The browser's picker opens **at the call**, not at the first `next()`: browsers open it only inside a
 *   user gesture, so call this in the click handler itself.
 * - Yields `{ video, audio }` once the user picked. `audio` is the tab's or system's sound and is `null`
 *   unless `constraints.audio` asked for it, the browser gives it for the picked surface and the user ticked it.
 *   The tracks come apart, not as a stream, because each goes its own way (e.g. on its own WebRTC sender),
 *   and a stream would keep listing a track that has ended.
 * - The video track is the capture. When it ends (the browser's own "Stop sharing", a closed window), the
 *   iteration ends and the audio track is stopped. When only the audio track ends, `{ video, audio: null }`
 *   is yielded and the capture goes on.
 * - Aborting `signal`, `break` and `return()` stop every track and end the iteration, so the browser's
 *   sharing bar goes away. An abort while the picker is open stops the capture as soon as it arrives.
 * - When the user dismisses the picker, the first `next()` rejects with the error of `getDisplayMedia`
 *   (`NotAllowedError`); where the browser has no screen capture (see {@link displayMediaSupported}), with a
 *   `TypeError`.
 *
 * ```ts
 * import { displayMediaTracks } from '@telperion/dom-utils/media/display-media-tracks';
 *
 * shareButton.addEventListener('click', async () => {
 *   for await (const { video, audio } of displayMediaTracks({ video: true, audio: true }, { signal })) {
 *     preview.srcObject = new MediaStream([video]);
 *     sendAudio(audio);
 *   }
 *   // here the capture has ended or was stopped
 * });
 * ```
 *
 * @param constraints The options of `getDisplayMedia`; by default video only, `audio: true` also asks for the sound
 * @param options The signal that stops the capture
 * @returns An async generator that yields the tracks, and again when the audio track ends alone
 */
export function displayMediaTracks(
  constraints: DisplayMediaStreamOptions = {},
  { signal }: DisplayMediaTracksOptions = {},
): AsyncGenerator<DisplayMediaTracks, void, undefined> {
  // A plain function body: the picker opens now, inside the caller's user gesture
  return abortableGenerator(signal, ended => {
    // The executor turns a missing `getDisplayMedia` into a rejection, like a dismissed picker
    const request = new Promise<MediaStream>(resolve => resolve(navigator.mediaDevices.getDisplayMedia(constraints)));

    // Whenever the iteration ends, also before the user picked: no capture stays on behind it
    void Promise.all([request, untilAborted(never(), ended)]).then(
      ([stream]) => stream.getTracks().forEach(track => track.stop()),
      () => undefined,
    );

    return capturedTracks(request, ended);
  });
}

/**
 * The tracks of the capture once it arrives, again without the audio when that ends first, until the video ends
 */
async function* capturedTracks(request: Promise<MediaStream>, ended: AbortSignal): AsyncGenerator<DisplayMediaTracks, void, undefined> {
  const opened = await untilAborted(request, ended);

  if (!opened) {
    return;
  }

  const [video] = opened.value.getVideoTracks() as [MediaStreamTrack];
  const [audio = null] = opened.value.getAudioTracks();
  const live = linkedAbortController(ended);

  video.addEventListener('ended', () => live.abort(), { once: true, signal: ended });

  yield { video, audio };

  // No audio is an audio that never ends: one wait for both cases, over when the video ends
  for await (const _ of events(audio ?? new EventTarget(), 'ended', { signal: live.signal })) {
    yield { video, audio: null };
  }
}
