import { filter, map } from 'rxjs/operators';

import { MessageEndpoint } from './message-endpoint';
import { EVENTS$, PUBLISHER_ID } from './selectors';

/**
 * Turns a method stub into an `Observable` of the bodies of the events published on `topic`
 *
 * Subscribing writes nothing to the transport: it only filters the events that arrive. The stream is hot
 * (events that arrived before the subscription are not replayed), neither completes nor errors, and leaves
 * out the events this object published itself. Works on clients, hosts and services alike.
 *
 * Events need `crypto.getRandomValues`: without it the stream errors at the first event of its topic.
 *
 * ```typescript
 * class Stats extends BroadcastMessageService {
 *   @Subscribe('stats')
 *   stats(): Observable<StatsDelta> {
 *     return null!;
 *   }
 * }
 * ```
 *
 * @param topic The topic publishers send on with {@link Publish}
 */
export function Subscribe(topic: string): MethodDecorator {
  return function(target, key, descriptor) {
    (descriptor as TypedPropertyDescriptor<unknown>).value = function(this: MessageEndpoint) {
      return this[EVENTS$].pipe(
        filter(event => event.topic === topic && event.publisher !== this[PUBLISHER_ID]),
        map(({ body }) => body),
      );
    };
  };
}
