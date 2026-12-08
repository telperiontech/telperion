import { computed, type Signal } from '@angular/core';

/**
 * The stream that plays the given tracks, as a signal, e.g. for `<video [srcObject]="stream()">`.
 *
 * - `null` tracks are left out; the signal is `null` while every track is `null`.
 * - A new `MediaStream` is made whenever a track changes, so the element restarts on the new tracks.
 *
 * ```ts
 * import { mediaStreamSignal, userMediaTrackSignal } from '@telperion/ng-pack/media';
 *
 * export class Preview {
 *   readonly camera = userMediaTrackSignal(signal({ video: true }));
 *   readonly microphone = userMediaTrackSignal(signal({ audio: true }));
 *   readonly stream = mediaStreamSignal(this.camera, this.microphone);
 * }
 * ```
 *
 * ```html
 * <video [srcObject]="stream()" autoplay muted></video>
 * ```
 *
 * @param tracks Signals of the tracks to play, `null` for none
 * @returns A signal of the stream of the present tracks, `null` without any
 */
export function mediaStreamSignal(...tracks: readonly Signal<MediaStreamTrack | null>[]): Signal<MediaStream | null> {
  const present = computed(() => tracks.map(track => track()).filter(track => track !== null), {
    equal: (previous, current) =>
      previous.length === current.length && previous.every((track, index) => track === current[index]),
  });

  return computed(() => (present().length ? new MediaStream(present()) : null));
}
