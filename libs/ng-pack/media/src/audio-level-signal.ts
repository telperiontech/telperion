import { type Injector, type Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { audioLevel } from '@telperion/dom-utils/media/audio';
import { fromAbortable } from '@telperion/rx-utils/from-abortable';
import { catchError, endWith, type Observable, of, startWith, switchMap } from 'rxjs';

/**
 * Options of {@link audioLevelSignal}
 */
export interface AudioLevelSignalOptions {
  /**
   * How often the level is read, in milliseconds
   *
   * @default 100
   */
  interval?: number;

  /**
   * How many samples each reading covers (`AnalyserNode.fftSize`)
   *
   * @default 512
   */
  fftSize?: number;

  /**
   * Injector to create the signal outside an injection context
   */
  injector?: Injector;
}

/**
 * The loudness of an audio track as a signal: the RMS of its samples, from 0 (silence) to 1 (full scale),
 * read every `interval` milliseconds. Built on `audioLevel` from `@telperion/dom-utils/media/audio`.
 *
 * - `0` while there is no track (`null`/`undefined`), before the first reading, after the track ended and
 *   when it cannot be measured (no Web Audio).
 * - When the track changes, the old one is no longer measured. Measuring stops when the injection context
 *   is destroyed; the track itself is never stopped.
 * - Every measurement shares one `AudioContext`, open only while some track is measured. Browsers start it
 *   only after a user gesture on the page; until then the level is 0.
 *
 * Chrome feeds a remote WebRTC track into Web Audio only while a media element also plays it: attach the
 * track's stream to an `<audio>` or `<video>` element (muted is enough), or the level stays 0.
 *
 * ```ts
 * import { audioLevelSignal, userMediaTrackSignal } from '@telperion/ng-pack/media';
 *
 * export class MicrophoneMeter {
 *   readonly microphone = userMediaTrackSignal(signal({ audio: true }));
 *   readonly level = audioLevelSignal(this.microphone);
 * }
 * ```
 *
 * @param track The audio track to measure, or nothing for silence
 * @param options How often to read the level, how many samples a reading covers, and the injector outside an injection context
 * @returns A signal of the level between 0 and 1
 */
export function audioLevelSignal(
  track: Signal<MediaStreamTrack | null | undefined>,
  { interval, fftSize, injector }: AudioLevelSignalOptions = {},
): Signal<number> {
  return toSignal(
    toObservable(track, { injector }).pipe(switchMap(current => (current ? levels(current, interval, fftSize) : of(0)))),
    { initialValue: 0, injector },
  );
}

/**
 * The levels of a track from silence, back to silence when it ends or cannot be measured
 */
function levels(track: MediaStreamTrack, interval: number | undefined, fftSize: number | undefined): Observable<number> {
  return fromAbortable(signal => audioLevel(track, { signal, interval, fftSize })).pipe(
    startWith(0),
    endWith(0),
    catchError(() => of(0)),
  );
}
