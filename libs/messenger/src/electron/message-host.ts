import { Observable, Subject } from 'rxjs';
import { filter, share, takeUntil, tap } from 'rxjs/operators';

import { EventMessage } from '../event-message.interface';
import { MessageEndpoint } from '../message-endpoint';
import { MessageHost } from '../message-host';
import { MessageResponse } from '../message-response.type';
import { EVENTS$, LISTEN, LISTENS_TO, PUBLISH, RESPONSE, TERMINATE_MESSAGE$ } from '../selectors';
import { ElectronConnection } from './connection';
import { ElectronOptions } from './options';
import { failure, isRequest } from './port';

/**
 * Answers requests between a page in an Electron window and the main process, and publishes and subscribes to events.
 * Create it with the `window` in the main process, and without options in the page.
 *
 * - In the main process, create it before the window loads the page: a page that connects while nothing in the main
 *   process has opened the channel is not heard.
 * - A page may send anything, so check the bodies in the handlers.
 * - When the page goes away (closed, reloaded, crashed), the handlers still answering it are stopped.
 *
 * ```typescript
 * class FilesHost extends ElectronMessageHost {
 *   @Listen('read')
 *   read(range: { id: string; from: number; length: number }): Promise<Uint8Array> {
 *     return readRange(range);
 *   }
 * }
 *
 * new FilesHost({ window, origin: 'app://my-app' }); // in the main process
 * ```
 */
export class ElectronMessageHost extends MessageHost {
  readonly #connection: ElectronConnection;
  readonly #terminated$ = new Subject<void>();
  /** The ids of the requests this host is still answering */
  readonly #open = new Set<string>();

  protected readonly [EVENTS$]: Observable<EventMessage>;

  /**
   * @param options The window in the main process, nothing in a page; and the channel's name, see {@link ElectronOptions}
   */
  constructor(options?: ElectronOptions) {
    super();

    this.#connection = ElectronConnection.of(options);
    this[EVENTS$] = MessageEndpoint.eventsOf(this.#connection.message$);
    this[LISTEN](this.#connection.message$.pipe(
      filter(isRequest),
      filter(({ path }) => this[LISTENS_TO](path)),
      tap(({ id }) => this.#open.add(id)),
      takeUntil(this.#terminated$),
      share(),
    ));
    this.#connection.gone$.pipe(takeUntil(this.#terminated$)).subscribe(() => this.#stop());
    this.#terminated$.subscribe(this.#connection.listen(path => this[LISTENS_TO](path)));
  }

  /**
   * Stops answering requests, also the ones it is still answering
   */
  terminate(): void {
    this.#terminated$.next();
    this.#stop();
  }

  protected [RESPONSE](message: MessageResponse): void {
    // Not open: already answered with an error, or its page has gone
    if (!this.#open.has(message.id)) return;

    if (message.completed) this.#open.delete(message.id);

    try {
      this.#connection.post(message);
    } catch (error) {
      // The answer cannot be copied: the request ends with the reason, and its handler stops
      this.#open.delete(message.id);
      this.#connection.post(failure(message.id, String(error)));
      this[TERMINATE_MESSAGE$].next(message.id);
    }
  }

  protected [PUBLISH](event: EventMessage): void {
    this.#connection.post(event);
  }

  /** Forgets the requests first, so stopped handlers do not answer them */
  #stop(): void {
    const ids = [...this.#open];

    this.#open.clear();
    ids.forEach(id => this[TERMINATE_MESSAGE$].next(id));
  }
}
