import { Observable } from 'rxjs';

import { makeAsyncIterator } from '@telperion/rx-utils/to-async-iteratable';

/**
 * An Observable that `for await` can also read. Each subscription, and each iteration, opens its own connection;
 * leaving the loop (`break`, `return`, a thrown error) closes it.
 *
 * Values that arrive while the loop body is still busy wait in a buffer: the server is not slowed down.
 *
 * ```typescript
 * for await (const event of client.events('/api/events')) {
 *   console.log(event.data);
 * }
 * ```
 */
export class SseStream<T> extends Observable<T> implements AsyncIterable<T> {
  constructor(source: Observable<T>) {
    super(subscriber => source.subscribe(subscriber));
  }

  [Symbol.asyncIterator](): AsyncGenerator<T, void, void> {
    return makeAsyncIterator(this);
  }
}
