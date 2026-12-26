import { uniqueId } from '@telperion/js-utils/unique-id';
import { Subject } from 'rxjs';

import { EventMessage } from '../event-message.interface';
import { MessageClient } from '../message-client';
import { MessageEndpoint } from '../message-endpoint';
import { MessageResponse } from '../message-response.type';
import { Message } from '../message.interface';
import { EVENTS$, GET_NEW_ID, PUBLISH, PUBLISHER_ID, RESPONSES$, SEND } from '../selectors';
import { type ElectronBridge, electronChannel } from './bridge';

/**
 * Sends requests from a page in an Electron window to the `ElectronMessageHost` named `name` in the main process, and
 * publishes and subscribes to events. The window's preload script opens the way with `exposeMessenger(name)`.
 *
 * Bodies are copied with the structured clone algorithm, so a `Uint8Array`, a `Date` or a `Map` arrives as one.
 *
 * ```typescript
 * class FilesClient extends ElectronMessageClient {
 *   @Request('read', { single: true })
 *   read(range: { id: string; from: number; length: number }): Promise<Uint8Array> {
 *     return null!;
 *   }
 * }
 *
 * const files = new FilesClient('files');
 * ```
 */
export class ElectronMessageClient extends MessageClient {
  readonly #bridge: ElectronBridge;

  protected readonly [RESPONSES$] = new Subject<MessageResponse>();
  protected readonly [EVENTS$] = MessageEndpoint.eventsOf(this[RESPONSES$]);

  /**
   * @param name The name given to `exposeMessenger` and to the host
   */
  constructor(name: string) {
    super();

    this.#bridge = ElectronMessageClient.#bridges[electronChannel(name)];
    this.#bridge.listen(message => this[RESPONSES$].next(message as MessageResponse));
  }

  /**
   * Whether the page runs in a window whose preload script called `exposeMessenger(name)`: `false` in a browser, for
   * an app that runs in both
   *
   * @param name The name given to `exposeMessenger`
   */
  static isExposed(name: string): boolean {
    return electronChannel(name) in ElectronMessageClient.#bridges;
  }

  /** The preload script's globals */
  static get #bridges(): Record<string, ElectronBridge> {
    return globalThis as unknown as Record<string, ElectronBridge>;
  }

  /** Async, so that a body that cannot be copied fails the request instead of throwing at the caller */
  protected async [SEND](message: Message): Promise<void> {
    this.#bridge.post(message);
  }

  protected [PUBLISH](event: EventMessage): void {
    this.#bridge.post(event);
  }

  protected [GET_NEW_ID](): string {
    return uniqueId(`${this[PUBLISHER_ID]}-`);
  }
}
