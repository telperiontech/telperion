import { computed, type Injector, type Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { type UserMediaTrackConstraints, userMediaTrack } from '@telperion/dom-utils/media/user-media-track';
import { fromAbortable } from '@telperion/rx-utils/from-abortable';
import { catchError, endWith, map, type Observable, of, switchMap } from 'rxjs';

/**
 * Options of {@link userMediaTrackSignal}
 */
export interface UserMediaTrackSignalOptions {
  /**
   * Injector to create the signal outside an injection context
   */
  injector?: Injector;
}

/**
 * The signal {@link userMediaTrackSignal} returns: the open track, and why opening failed
 */
export interface UserMediaTrackSignal extends Signal<MediaStreamTrack | null> {
  /**
   * The error of `getUserMedia` (e.g. a `NotAllowedError` `DOMException`), `undefined` when none
   */
  readonly error: Signal<unknown>;
}

interface TrackState {
  track: MediaStreamTrack | null;
  error: unknown;
}

/**
 * A camera or microphone track as a signal, opened for the current constraints.
 *
 * - `null` while there are no constraints (`null`/`undefined`), while the track opens, after it ended
 *   (device unplugged, permission revoked) and when opening failed; `error()` then tells why.
 * - When the constraints change, the old track is stopped and a new one opened.
 * - The track is stopped when the injection context is destroyed.
 *
 * ```ts
 * import { userMediaTrackSignal } from '@telperion/ng-pack/media';
 *
 * export class MediaService {
 *   readonly cameraId = signal<string | null>(null);
 *   readonly camera = userMediaTrackSignal(computed(() => {
 *     const deviceId = this.cameraId();
 *
 *     return deviceId ? { video: { deviceId: { exact: deviceId } } } : null;
 *   }));
 * }
 * ```
 *
 * @param constraints Constraints of one kind (`audio` or `video`), or nothing for no track
 * @param options The injector, outside an injection context
 * @returns A signal of the track, with an `error` signal
 */
export function userMediaTrackSignal(
  constraints: Signal<UserMediaTrackConstraints | null | undefined>,
  { injector }: UserMediaTrackSignalOptions = {},
): UserMediaTrackSignal {
  const closed: TrackState = { track: null, error: undefined };
  const state = toSignal(
    toObservable(constraints, { injector }).pipe(switchMap(current => (current ? trackStates(current) : of(closed)))),
    { initialValue: closed, injector },
  );

  return Object.assign(
    computed(() => state().track),
    { error: computed(() => state().error) },
  );
}

/**
 * The track while it is open, then `null`; or the error of opening it
 */
function trackStates(constraints: UserMediaTrackConstraints): Observable<TrackState> {
  return fromAbortable(signal => userMediaTrack(constraints, { signal })).pipe(
    map((track): TrackState => ({ track, error: undefined })),
    endWith<TrackState>({ track: null, error: undefined }),
    catchError((error: unknown) => of<TrackState>({ track: null, error })),
  );
}
