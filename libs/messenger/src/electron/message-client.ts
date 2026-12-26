import { uniqueId } from '@telperion/js-utils/unique-id';
import { merge, Observable } from 'rxjs';
import { filter } from 'rxjs/operators';

import { EventMessage } from '../event-message.interface';
import { MessageClient } from '../message-client';
import { MessageEndpoint } from '../message-endpoint';
import { MessageResponse } from '../message-response.type';
import { Message } from '../message.interface';
import { EVENTS$, GET_NEW_ID, PUBLISH, PUBLISHER_ID, RESPONSES$, SEND } from '../selectors';
import { DEFAULT_CHANNEL_NAME, electronChannel } from './channel';
import { ElectronConnection } from './connection';
import { ElectronOptions } from './options';
import { isResponse } from './port';

// A symbol key, not a `#private` field: `ElectronMessageService` mixes this class in by copying its own properties
// and prototype methods, and private fields cannot be copied
const CONNECTION = Symbol('ElectronMessageClient Connection');

/**
 * Sends requests between a page in an Electron window and the main process, and publishes and subscribes to events.
 * Create it without options in the page, and with the `window` in the main process. The window's preload script opens
 * the way with `exposeMessenger()`.
 *
 * - Bodies are copied with the structured clone algorithm, so a `Uint8Array`, a `Date` or a `Map` arrives as one.
 * - A request fails when nothing on the other side listens on its path.
 * - In the main process a request waits until the page is there. It fails when the page goes away before it answers,
 *   and when the window is closed. An event published while there is no page is dropped.
 *
 * ```typescript
 * class FilesClient extends ElectronMessageClient {
 *   @Request('read', { single: true })
 *   read(range: { id: string; from: number; length: number }): Promise<Uint8Array> {
 *     return null!;
 *   }
 * }
 *
 * const files = new FilesClient(); // in the page
 * ```
 */
export class ElectronMessageClient extends MessageClient {
  private readonly [CONNECTION]: ElectronConnection;

  protected readonly [RESPONSES$]: Observable<MessageResponse>;
  protected readonly [EVENTS$]: Observable<EventMessage>;

  /**
   * @param options The window in the main process, nothing in a page; and the channel's name, see {@link ElectronOptions}
   */
  constructor(options?: ElectronOptions) {
    super();

    this[CONNECTION] = ElectronConnection.of(options);
    this[RESPONSES$] = merge(this[CONNECTION].message$, this[CONNECTION].failure$).pipe(filter(isResponse));
    this[EVENTS$] = MessageEndpoint.eventsOf(this[CONNECTION].message$);
  }

  /**
   * Whether the page runs in a window whose preload script called `exposeMessenger`: `false` in a browser, for an app
   * that runs in both
   *
   * @param name The channel's name, when `exposeMessenger` was given one
   */
  static isExposed(name = DEFAULT_CHANNEL_NAME): boolean {
    return electronChannel(name) in globalThis;
  }

  protected [SEND](message: Message): Promise<void> {
    return this[CONNECTION].request(message);
  }

  protected [PUBLISH](event: EventMessage): void {
    this[CONNECTION].post(event);
  }

  protected [GET_NEW_ID](): string {
    return uniqueId(`${this[PUBLISHER_ID]}-`);
  }
}
