import { EMPTY, firstValueFrom, from, fromEvent, Observable } from 'rxjs';
import { catchError, filter, map, switchMap } from 'rxjs/operators';

import { EventMessage } from '../event-message.interface';
import { MessageEndpoint } from '../message-endpoint';
import { CHANNEL_PATH_SPLITTER } from './channel-path-splitter';
import { IFramePromise, IFrameType } from './iframe.type';

/**
 * The frame of the latest `initialize()`, once it resolves; a frame that fails to resolve stands for no frame at all
 */
function framesOf(frames$: Observable<IFramePromise>): Observable<IFrameType> {
  return frames$.pipe(switchMap(frame => from(frame).pipe(catchError(() => EMPTY))));
}

/**
 * The events of the channel `channelName`, with the bare topic: from the target frame's window when there is a
 * target frame, from any window otherwise. The same rule for clients and hosts.
 *
 * @param frames$ The target frame promise of each `initialize()`
 * @param channelName The channel's name, read when an event arrives
 */
export function iframeEventsOf(frames$: Observable<IFramePromise>, channelName: () => string): Observable<EventMessage> {
  // One switch for the promise and the listener: a new `initialize()` (or `terminate()`) drops the old
  // listener right away, not once the new frame resolves
  const messages$ = frames$.pipe(
    switchMap(frame$ => from(frame$).pipe(
      catchError(() => EMPTY),
      switchMap(frame => fromEvent<MessageEvent>(window, 'message').pipe(
        filter(({ source }) => !frame || source === frame.contentWindow),
        map(({ data }) => data),
      )),
    )),
  );

  return MessageEndpoint.eventsOf(messages$).pipe(
    map(event => [event, event.topic.split(CHANNEL_PATH_SPLITTER)] as const),
    filter(([, [channel]]) => channel === channelName()),
    map(([event, [, topic]]) => ({ ...event, topic })),
  );
}

/**
 * Posts an event on the channel `channelName`: to the target frame's window when there is a target frame, to
 * `window.parent` otherwise. The same rule for clients and hosts.
 *
 * @param frames$ The target frame promise of each `initialize()`
 * @param channelName The channel's name
 * @param event The event, with the bare topic
 */
export async function postIframeEvent(frames$: Observable<IFramePromise>, channelName: string, event: EventMessage): Promise<void> {
  const frame = await firstValueFrom(framesOf(frames$));

  (frame?.contentWindow ?? window.parent).postMessage({ ...event, topic: `${channelName}${CHANNEL_PATH_SPLITTER}${event.topic}` }, '*');
}
