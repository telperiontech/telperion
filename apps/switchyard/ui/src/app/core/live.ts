import { computed, Injectable } from '@angular/core';
import { sseStateSignal } from '@telperion/ng-pack/sse-client';

import { Now } from './api';

/**
 * The state of everything, live: every message of the event stream is the whole of it. A page provides
 * it for itself, so the stream is open as long as the page.
 */
@Injectable()
export class Live {
  readonly #stream = sseStateSignal('/api/events', { keep: 1 });
  readonly #message = computed(() => this.#stream().events.at(0)?.data);

  readonly connected = computed(() => this.#stream().status.type === 'open');

  /** The latest state; null until the first message. A lost connection keeps it. */
  readonly now = computed(() => {
    const message = this.#message();

    return message ? (JSON.parse(message) as Now) : null;
  });

  /** What to say until the first message. */
  readonly waiting = computed(() => (['connecting', 'open'].includes(this.#stream().status.type) ? 'Loading…' : 'The server does not answer. Trying again.'));
}
