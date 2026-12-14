import { computed, inject, InjectionToken, Injector, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type DisplayMediaTracks, displayMediaTracks } from '@telperion/dom-utils/media/display-media-tracks';
import { compact } from '@telperion/js-utils/array/compact';
import { fromAbortable } from '@telperion/rx-utils/from-abortable';
import { catchError, endWith, map, merge, type Observable, of, startWith, switchMap } from 'rxjs';

/**
 * Captures a screen for {@link displayMediaTracksSignal}: opens the picker at the call, yields the tracks of the
 * capture, ends when the capture ends and stops it when `signal` aborts, like `displayMediaTracks`
 */
export type DisplayMediaCapture = (
  constraints: DisplayMediaStreamOptions,
  options: { signal: AbortSignal },
) => AsyncIterable<DisplayMediaTracks>;

/**
 * The screen capture {@link displayMediaTracksSignal} uses: `displayMediaTracks` of `@telperion/dom-utils`.
 * Provide another one in tests, which have no picker.
 *
 * ```ts
 * TestBed.configureTestingModule({
 *   providers: [{ provide: DISPLAY_MEDIA_CAPTURE, useValue: async function* () { yield { video, audio: null }; } }],
 * });
 * ```
 */
export const DISPLAY_MEDIA_CAPTURE = new InjectionToken<DisplayMediaCapture>('DISPLAY_MEDIA_CAPTURE', {
  providedIn: 'root',
  factory: () => displayMediaTracks,
});

/**
 * Options of {@link displayMediaTracksSignal}
 */
export interface DisplayMediaTracksSignalOptions {
  /**
   * Injector to create the signal outside an injection context
   */
  injector?: Injector;
}

/**
 * The signal {@link displayMediaTracksSignal} returns: the tracks of the capture, each track on its own, and
 * why opening failed
 */
export interface DisplayMediaTracksSignal extends Signal<DisplayMediaTracks | null> {
  /**
   * The picture of the shared screen, window or tab, `null` while nothing is shared
   */
  readonly video: Signal<MediaStreamTrack | null>;

  /**
   * The sound shared with it, `null` while nothing is shared and when the capture has none
   */
  readonly audio: Signal<MediaStreamTrack | null>;

  /**
   * The error of the last request (e.g. a `NotAllowedError` `DOMException` when the user dismissed the picker,
   * a `TypeError` where the browser has no screen capture), `undefined` when none
   */
  readonly error: Signal<unknown>;
}

interface CaptureState {
  tracks: DisplayMediaTracks | null;
  error: unknown;
}

/**
 * A screen capture as signals, driven by requests.
 *
 * Unlike a camera, a screen share is asked for by an event, not held as a state: the browser can end it by
 * itself (its own "Stop sharing"), and its picker opens only inside a user gesture. So this takes a stream of
 * requests, and the capture starts synchronously with each one: emit from the click handler itself.
 *
 * - A request with the options of `getDisplayMedia` (`{}` for video only, `{ audio: true }` to also ask for
 *   the sound) opens the picker; `null`/`undefined` is a request to stop. Each request stops the capture before it.
 * - `null` while nothing is shared: before the first request, while the user picks, after a request to stop,
 *   after the capture ended by itself and when opening failed; `error()` then tells why.
 * - `video()` and `audio()` are the tracks on their own, e.g. one for each WebRTC sender. `audio()` is `null`
 *   when the capture has no sound, and turns `null` when the audio track ends before the video.
 * - The capture is stopped when the injection context is destroyed.
 *
 * ```ts
 * import { displayMediaTracksSignal, mediaStreamSignal } from '@telperion/ng-pack/media';
 *
 * export class MediaService {
 *   readonly screenRequests = new Subject<DisplayMediaStreamOptions | null>();
 *   readonly screen = displayMediaTracksSignal(this.screenRequests);
 *   readonly screenPreview = mediaStreamSignal(this.screen.video);
 * }
 * ```
 *
 * ```html
 * <button (click)="media.screenRequests.next({ audio: true })">Share screen</button>
 * <button (click)="media.screenRequests.next(null)">Stop sharing</button>
 * ```
 *
 * @param requests The options of `getDisplayMedia` to share with, or nothing to stop sharing
 * @param options The injector, outside an injection context
 * @returns A signal of the tracks, with `video`, `audio` and `error` signals
 */
export function displayMediaTracksSignal(
  requests: Observable<DisplayMediaStreamOptions | null | undefined>,
  { injector = inject(Injector) }: DisplayMediaTracksSignalOptions = {},
): DisplayMediaTracksSignal {
  const capture = injector.get(DISPLAY_MEDIA_CAPTURE);
  const closed: CaptureState = { tracks: null, error: undefined };
  const state = toSignal(
    requests.pipe(
      // A request to stop is a request for no capture: the list of captures to run is empty then
      switchMap(constraints =>
        merge(...compact([constraints]).map(wanted => captureStates(capture, wanted))).pipe(startWith(closed)),
      ),
    ),
    { initialValue: closed, injector },
  );

  return Object.assign(
    computed(() => state().tracks),
    {
      video: computed(() => state().tracks?.video ?? null),
      audio: computed(() => state().tracks?.audio ?? null),
      error: computed(() => state().error),
    },
  );
}

/**
 * The tracks while the capture runs, then `null`; or the error of opening it
 */
function captureStates(capture: DisplayMediaCapture, constraints: DisplayMediaStreamOptions): Observable<CaptureState> {
  return fromAbortable(signal => capture(constraints, { signal })).pipe(
    map((tracks): CaptureState => ({ tracks, error: undefined })),
    endWith<CaptureState>({ tracks: null, error: undefined }),
    catchError((error: unknown) => of<CaptureState>({ tracks: null, error })),
  );
}
