import { Subject } from "rxjs";
import { EventMessage } from "../event-message.interface";
import { MessageClient } from "../message-client";
import { MessageEndpoint } from "../message-endpoint";
import { MessageResponse } from "../message-response.type";
import { Message } from "../message.interface";
import { EVENTS$, GET_NEW_ID, PUBLISH, RESPONSES$, SEND } from "../selectors";
import { DEFAULT_CHANNEL_NAME } from "./default-channel-name";

interface MessageEvent<T> {
  data: T;
}

// Symbol keys, not `#private` fields: `BroadcastMessageService` mixes this class in by copying
// its own properties and prototype methods, and private fields cannot be copied
const CHANNEL = Symbol('BroadcastMessageClient Channel');
const HANDLER = Symbol('BroadcastMessageClient Message Handler');

/**
 * Sends requests to the {@link BroadcastMessageHost}s of other tabs, windows and frames of the same origin,
 * over a `BroadcastChannel` named `channelName`. Publishes events to, and subscribes to the events of, every other
 * object on the channel.
 */
export class BroadcastMessageClient extends MessageClient {
  protected [RESPONSES$] = new Subject<MessageResponse>();
  protected [EVENTS$] = MessageEndpoint.eventsOf(this[RESPONSES$]);

  private [CHANNEL]: BroadcastChannel;

  constructor(channelName = DEFAULT_CHANNEL_NAME) {
    super();

    this[CHANNEL] = new BroadcastChannel(channelName);

    this[CHANNEL].addEventListener('message', this[HANDLER]);
  }

  protected [SEND]<T>(message: Message<T>) {
    this[CHANNEL].postMessage(message);
  }

  protected [PUBLISH](event: EventMessage) {
    this[CHANNEL].postMessage(event);
  }

  private [HANDLER] = (event: MessageEvent<MessageResponse>) => {
    this[RESPONSES$].next(event.data);
  };

  protected [GET_NEW_ID](): string {
    return crypto.randomUUID();
  }
}
