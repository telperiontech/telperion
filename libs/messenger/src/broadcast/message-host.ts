import { Subject } from "rxjs";
import { EventMessage } from "../event-message.interface";
import { MessageEndpoint } from "../message-endpoint";
import { MessageHost } from "../message-host";
import { MessageResponse } from "../message-response.type";
import { Message } from "../message.interface";
import { DEFAULT_CHANNEL_NAME } from "./default-channel-name";
import { EVENTS$, LISTEN, PUBLISH, RESPONSE } from "../selectors";

interface MessageEvent<T> {
  data: T;
}

/**
 * Answers the requests of {@link BroadcastMessageClient}s of other tabs, windows and frames of the same origin,
 * received over a `BroadcastChannel` named `channelName`. Publishes events to, and subscribes to the events of,
 * every other object on the channel.
 */
export class BroadcastMessageHost extends MessageHost {
  #requests$ = new Subject<Message>();
  /** The answers to post; completed by `terminate()`, so those still pending by then are dropped */
  #responses$ = new Subject<MessageResponse>();
  #channel: BroadcastChannel;

  protected [EVENTS$] = MessageEndpoint.eventsOf(this.#requests$);

  constructor(channelName = DEFAULT_CHANNEL_NAME) {
    super();

    this.#channel = new BroadcastChannel(channelName);

    this.#channel.addEventListener('message', this.#handler);
    this.#responses$.subscribe(response => this.#channel.postMessage(response));
    this[LISTEN](this.#requests$);
  }

  protected [RESPONSE](message: MessageResponse) {
    this.#responses$.next(message);
  }

  protected [PUBLISH](event: EventMessage) {
    this.#channel.postMessage(event);
  }

  /** Closes the channel. Requests that are still being answered get no answer from this host. */
  terminate() {
    this.#responses$.complete();
    this.#channel.removeEventListener('message', this.#handler);
    this.#channel.close();
  }

  #handler = (event: MessageEvent<Message>) => {
    this.#requests$.next(event.data);
  };
}
