import { Observable } from 'rxjs';
import { filter } from 'rxjs/operators';

import { EventMessage } from './event-message.interface';
import { EVENTS$, PUBLISH, PUBLISHER_ID } from './selectors';

/**
 * One end of a transport: the base of {@link MessageClient} and {@link MessageHost}
 *
 * Owns what both sides share: the one-way events of {@link Publish} and {@link Subscribe}, which, unlike requests,
 * have no direction.
 */
export abstract class MessageEndpoint {
  /**
   * The id this object publishes its events with: its own subscriptions drop the events that carry it
   *
   * Created at the first read, which then replaces this getter on the object with the id. An object that uses no
   * events therefore needs no `crypto`.
   *
   * @throws Error at each read in a runtime without `crypto.getRandomValues`
   */
  protected get [PUBLISHER_ID](): string {
    const value = MessageEndpoint.#newPublisherId();

    Object.defineProperty(this, PUBLISHER_ID, { value });

    return value;
  }

  /**
   * The events that reach this object, unwrapped by the transport (the bare topic)
   */
  protected abstract readonly [EVENTS$]: Observable<EventMessage>;

  /**
   * Publish decorators use this method to send an event the transport's way
   *
   * Wait until the transport is ready, then send. A failure is dropped by the decorator.
   *
   * @param event Event to send
   */
  protected abstract [PUBLISH](event: EventMessage): void | Promise<void>;

  /**
   * The events among the messages a transport receives, for transports to build their `[EVENTS$]` with: they carry
   * a `topic` and a `publisher`, which requests and responses do not
   *
   * @param messages$ Every message the transport receives
   */
  static eventsOf(messages$: Observable<unknown>): Observable<EventMessage> {
    return messages$.pipe(filter(MessageEndpoint.#isEvent));
  }

  static #isEvent(message: unknown): message is EventMessage {
    const { topic, publisher } = (message ?? {}) as Partial<EventMessage>;

    return typeof topic === 'string' && typeof publisher === 'string';
  }

  /**
   * A random id: unique across realms (tabs, frames, workers), also outside secure contexts
   */
  static #newPublisherId(): string {
    if (typeof globalThis.crypto?.getRandomValues !== 'function') {
      throw new Error('@telperion/messenger: a publisher id needs crypto.getRandomValues, which this runtime does not have');
    }

    return Array.from(crypto.getRandomValues(new Uint32Array(4)), part => part.toString(16).padStart(8, '0')).join('');
  }
}
