import { concat, distinctUntilChanged, from, fromEvent, map, merge, Observable, of, shareReplay, startWith, switchMap } from 'rxjs';

/**
 * The `readyState` of the data channel each `initialize()` creates: `connecting` until the channel
 * exists, then its state on each `open` and `close` event. A new `initialize()` starts over with
 * the new channel. Replays the current state; stays `connecting` while no channel can be created
 * (no connection yet, or it failed).
 *
 * @param channels$ The channel promise of each `initialize()`
 */
export function readyStateOf(channels$: Observable<Promise<RTCDataChannel>>): Observable<RTCDataChannelState> {
  return channels$.pipe(
    switchMap(created => concat(
      of<RTCDataChannelState>('connecting'),
      from(created).pipe(
        switchMap(channel => merge(fromEvent(channel, 'open'), fromEvent(channel, 'close')).pipe(
          startWith(null),
          map(() => channel.readyState),
        )),
      ),
    )),
    distinctUntilChanged(),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
}
