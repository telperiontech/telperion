import { noop } from '@telperion/js-utils/function/noop';

import { MessageEndpoint } from './message-endpoint';
import { PUBLISH, PUBLISHER_ID } from './selectors';

/**
 * Turns a method stub into publishing an event on `topic`, with the stub's argument as the body
 *
 * The event goes to whoever subscribes to `topic` on the other end of the transport, or ends of a fan-out
 * transport. There is no reply, no acknowledgement and no delivery guarantee: the event waits until the
 * transport is ready, and is dropped if the transport is closed or sending fails. The object that publishes
 * never receives its own events. Works on clients, hosts and services alike.
 *
 * Events need `crypto.getRandomValues`: without it the stub throws.
 *
 * ```typescript
 * class Stats extends BroadcastMessageService {
 *   @Publish('stats')
 *   publishStats(delta: StatsDelta): void {}
 * }
 * ```
 *
 * @param topic The topic subscribers listen to with {@link Subscribe}
 */
export function Publish(topic: string): MethodDecorator {
  return function(target, key, descriptor) {
    (descriptor as TypedPropertyDescriptor<unknown>).value = function(this: MessageEndpoint, body: unknown): void {
      // Read before the promise: a runtime that cannot create the id throws here, instead of losing every event silently
      const event = { topic, body, publisher: this[PUBLISHER_ID] };

      // A throwing send becomes a rejection, and is dropped with it
      new Promise<void>(resolve => resolve(this[PUBLISH](event))).catch(noop);
    };
  };
}
