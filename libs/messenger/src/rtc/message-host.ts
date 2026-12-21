import { noop } from '@telperion/js-utils/function/noop';
import { call } from '@telperion/js-utils/function/call';
import { NEVER } from '@telperion/js-utils/promise/never';
import { Observable, ReplaySubject, Subject } from 'rxjs';

import { EventMessage } from '../event-message.interface';
import { MessageEndpoint } from '../message-endpoint';
import { MessageHost } from '../message-host';
import { MessageResponse } from '../message-response.type';
import { Message } from '../message.interface';
import { EVENTS$, LISTEN, PUBLISH, RESPONSE } from '../selectors';
import { RTCConnectionArg } from './rtc.type';
import { DEFAULT_CHANNEL_NAME } from './default-channel-name';
import { initialize } from './initializer';
import { readyStateOf } from './ready-state';
import { sendEvent } from './send-event';

const CHANNEL_NAME = Symbol('RTCMessageHost Channel Name');
const CHANNEL = Symbol('RTCMessageHost Channel');
const CHANNEL_OPEN = Symbol('RTCMessageHost Channel Open');
const CHANNELS = Symbol('RTCMessageHost Channels');
const DEINITIALIZE = Symbol('RTCMessageHost Deinitialize');
const INCOMING_EVENTS = Symbol('RTCMessageHost Incoming Events');
const REQUESTS = Symbol('RTCMessageHost Requests');
export const READY = Symbol('RTCMessageHost Ready');
export const CREATED = Symbol('RTCMessageHost Created');

/**
 * WebRTC DataChannel message host that listens for incoming request messages
 * and dispatches responses over the same negotiated channel.
 *
 * Both peers must create the channel with an identical name and negotiated ID.
 * The ID is derived automatically from the channel name via an FNV-1a hash
 * unless an explicit `channelId` is supplied.
 *
 * Use `@Listen` decorators to register request handlers. The host begins
 * listening as soon as it is constructed; pass a connection later via
 * {@link initialize} if one is not available at construction time.
 *
 * @example
 * ```typescript
 * class GameHost extends RTCMessageHost {
 *   @Listen('move')
 *   handleMove(position: [number, number]): Observable<boolean> {
 *     return of(applyMove(position));
 *   }
 * }
 *
 * const host = new GameHost(peerConnection, 'game-events');
 * ```
 */
export class RTCMessageHost extends MessageHost {
  private [REQUESTS] = new Subject<Message>();
  private [CHANNEL_NAME]: string;
  private [CHANNEL]: Promise<RTCDataChannel> = NEVER;
  private [CHANNEL_OPEN]: Promise<RTCDataChannel> = NEVER;
  private [DEINITIALIZE]: Promise<() => void> = Promise.resolve(noop);
  /** The channel promise of each initialization */
  private [CHANNELS] = new ReplaySubject<Promise<RTCDataChannel>>(1);
  /** The events (`type: 'event'`) from the peer */
  private [INCOMING_EVENTS] = new Subject<EventMessage>();

  protected [EVENTS$] = MessageEndpoint.eventsOf(this[INCOMING_EVENTS]);

  /**
   * The `readyState` of the data channel: `connecting` until the channel is created, then its state
   * on each `open` and `close`. Follows the new channel after `initialize()`, replays the current
   * state, and does not complete (the channel can be initialized again).
   */
  readonly readyState$: Observable<RTCDataChannelState> = readyStateOf(this[CHANNELS]);

  private get [CREATED]() {
    return this[CHANNEL];
  }

  /** Resolves with the `RTCDataChannel` once it has been created (may not yet be open). */
  get created(): Promise<RTCDataChannel> {
    return this[CREATED];
  }

  private get [READY](): Promise<RTCDataChannel> {
    return this[CHANNEL_OPEN];
  }

  /** Resolves with the `RTCDataChannel` once it is open and ready to transmit. */
  get ready(): Promise<RTCDataChannel> {
    return this[READY];
  }

  /**
   * @param connection  - RTCPeerConnection instance, promise, or factory function. Omit to initialize later via {@link initialize}.
   * @param channelName - Name for the negotiated data channel. Determines the channel ID via FNV-1a hash.
   * @param channelId   - Explicit negotiated channel ID. Overrides the hash-derived default.
   */
  constructor(
    connection?: RTCConnectionArg,
    channelName = DEFAULT_CHANNEL_NAME,
    channelId?: number
  ) {
    super();

    this[CHANNEL_NAME] = channelName;
    RTCMessageHost.prototype.initialize.call(this, connection, channelId);
    this[LISTEN](this[REQUESTS]);
  }

  /**
   * (Re)initializes the data channel with a new connection.
   * Cleans up the previous channel before establishing a new one.
   *
   * @param connection - RTCPeerConnection instance, promise, or factory function.
   * @param channelId  - Optional new channel ID. Defaults to the current channel ID.
   */
  initialize(connection?: RTCConnectionArg, channelId?: number): void {
    initialize({
      context: this,
      selectors: {
        channel: CHANNEL,
        channelOpen: CHANNEL_OPEN,
        channels: CHANNELS,
        deinit: DEINITIALIZE,
        emitter: REQUESTS,
        events: INCOMING_EVENTS
      },
      connection,
      channelName: this[CHANNEL_NAME],
      channelId,
      messageFilterType: 'request'
    });
  }

  /** Closes the data channel and removes event listeners. */
  public terminate(): void {
    this[DEINITIALIZE].then(call);
  }

  /** Sends an event once the channel is open; dropped if it is closed by then. */
  protected [PUBLISH](event: EventMessage) {
    return sendEvent(this[CHANNEL_OPEN], event);
  }

  protected async [RESPONSE](message: MessageResponse) {
    const dataChannel = await this[CHANNEL_OPEN];

    // If the channel closed, the requester is gone, so the response is dropped.
    if (dataChannel.readyState !== 'open') return;

    try {
      dataChannel.send(JSON.stringify({...message, type: 'response' }));
    } catch {
      // The channel closed while sending. The requester is gone, so drop it.
    }
  }
}
