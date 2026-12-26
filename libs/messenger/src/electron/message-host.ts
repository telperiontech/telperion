import { type IpcMainEvent, ipcMain, type MessagePortMain, type WebFrameMain } from 'electron';
import { connectable, EMPTY, fromEvent, merge, type Observable, of, Subject } from 'rxjs';
import { filter, finalize, map, mergeMap, takeUntil } from 'rxjs/operators';

import { EventMessage } from '../event-message.interface';
import { MessageEndpoint } from '../message-endpoint';
import { MessageHost } from '../message-host';
import { MessageResponse } from '../message-response.type';
import { Message } from '../message.interface';
import { EVENTS$, LISTEN, LISTENS_TO, PUBLISH, RESPONSE, TERMINATE_MESSAGE$ } from '../selectors';
import { electronChannel } from './bridge';

/**
 * Options of {@link ElectronMessageHost}
 */
export interface ElectronMessageHostOptions {
  /**
   * Whether a page may use the host: called with the page's frame when it connects. A page it refuses, or throws for,
   * gets an error for every request, and no events.
   *
   * Compare the whole `origin` of the frame, not the start of its `url`: `app://files.example` starts with `app://files`.
   */
  accepts: (frame: WebFrameMain) => boolean;
}

/** An accepted page: its port, and the ids of its requests that are still being answered */
interface Connection {
  port: MessagePortMain;
  open: Set<string>;
}

/**
 * Answers, in Electron's main process, the requests of the `ElectronMessageClient`s named `name` in the pages that
 * `accepts` lets in. Publishes events to all of these pages, and subscribes to the events of any of them; it does not
 * relay the events of one page to the others.
 *
 * - Create it before a window loads a page that calls `exposeMessenger(name)`, and once per name: one host answers
 *   every window.
 * - Every request is answered: with an error when the page is refused or nothing listens on the path.
 * - When a page goes away (closed, reloaded, crashed), the handlers still answering it are stopped.
 * - Check the bodies in the handlers: a page may send anything.
 *
 * ```typescript
 * class FilesHost extends ElectronMessageHost {
 *   @Listen('read')
 *   read(range: { id: string; from: number; length: number }): Promise<Uint8Array> {
 *     return readRange(range);
 *   }
 * }
 *
 * new FilesHost('files', { accepts: frame => frame.origin === 'app://my-app' });
 * ```
 */
export class ElectronMessageHost extends MessageHost {
  /** The accepted pages, by a key of the host's own */
  readonly #connections = new Map<string, Connection>();
  readonly #terminated$ = new Subject<void>();
  readonly #accepts: ElectronMessageHostOptions['accepts'];

  protected readonly [EVENTS$]: Observable<EventMessage>;

  /**
   * @param name The name given to `exposeMessenger` and to the clients
   * @param options Which pages may use the host, see {@link ElectronMessageHostOptions}
   */
  constructor(name: string, { accepts }: ElectronMessageHostOptions) {
    super();

    const channel = electronChannel(name);

    // Two hosts would both answer each request, the one without the path with an error
    if (ipcMain.listenerCount(channel) > 0) {
      throw new Error(`There is already an ElectronMessageHost named "${name}"`);
    }

    this.#accepts = accepts;

    // Connected right away, so pages are known (and get events) even when nothing listens or subscribes yet
    const messages$ = connectable(
      fromEvent(ipcMain, channel, (event: IpcMainEvent) => event).pipe(
        // The frame is read now: it is `null` once the page has gone
        mergeMap(({ senderFrame, ports }) => merge(...ports.map(port => this.#messagesOf(port, this.#isAccepted(senderFrame))))),
        takeUntil(this.#terminated$),
      ),
      { connector: () => new Subject<Message>(), resetOnDisconnect: false },
    );

    this[EVENTS$] = MessageEndpoint.eventsOf(messages$);
    this[LISTEN](messages$);
    messages$.connect();
  }

  /**
   * Disconnects every page, stops the handlers still answering them, and frees the name for another host
   */
  terminate(): void {
    this.#terminated$.next();
  }

  protected [RESPONSE](message: MessageResponse): void {
    const [key] = message.id.split(':', 1);
    const connection = this.#connections.get(key);

    // Not open: already answered with an error, or its page has gone
    if (!connection?.open.has(message.id)) return;

    if (message.completed) connection.open.delete(message.id);

    try {
      connection.port.postMessage({ ...message, id: ElectronMessageHost.#idOf(message.id) });
    } catch (error) {
      // The answer cannot be copied: the request ends with the reason, and its handler stops
      connection.open.delete(message.id);
      connection.port.postMessage(ElectronMessageHost.#failure(ElectronMessageHost.#idOf(message.id), String(error)));
      this[TERMINATE_MESSAGE$].next(message.id);
    }
  }

  protected [PUBLISH](event: EventMessage): void {
    this.#connections.forEach(({ port }) => port.postMessage(event));
  }

  /**
   * The messages of a page until its port closes. Requests get ids that name the page; the ones the host does not
   * take are answered here, and events of a refused page are dropped.
   */
  #messagesOf(port: MessagePortMain, accepted: boolean): Observable<Message> {
    const key = crypto.randomUUID();
    const connection: Connection = { port, open: new Set() };
    const messages$ = fromEvent(port, 'message', ({ data }: { data: unknown }) => data);

    [connection].filter(() => accepted).forEach(value => this.#connections.set(key, value));
    // Messages wait in the port until it starts, and then arrive in a later task: nothing is missed
    port.start();

    return merge(
      messages$.pipe(
        filter(ElectronMessageHost.#isRequest),
        mergeMap(request => {
          const [refusal] = this.#refusalsOf(request, accepted);

          return refusal ? (port.postMessage(ElectronMessageHost.#failure(request.id, refusal)), EMPTY) : of(request);
        }),
        map(request => ({ ...request, id: `${key}:${request.id}` })),
        filter(({ id }) => !!connection.open.add(id)),
      ),
      MessageEndpoint.eventsOf(messages$).pipe(filter(() => accepted)) as Observable<unknown> as Observable<Message>,
    ).pipe(
      takeUntil(fromEvent(port, 'close')),
      finalize(() => {
        // Forgets the page first, so stopped handlers do not answer it
        this.#connections.delete(key);
        port.close();
        connection.open.forEach(id => this[TERMINATE_MESSAGE$].next(id));
      }),
    );
  }

  /** Why the host does not take a request: nothing when it does */
  #refusalsOf({ path }: Message, accepted: boolean): string[] {
    return [
      ...[`The host does not accept this page`].filter(() => !accepted),
      ...[`Nothing listens on "${path}"`].filter(() => !this[LISTENS_TO](path)),
    ];
  }

  #isAccepted(frame: WebFrameMain | null): boolean {
    try {
      return frame !== null && this.#accepts(frame) === true;
    } catch {
      return false;
    }
  }

  /** The id the page gave a request */
  static #idOf(id: string): string {
    return id.slice(id.indexOf(':') + 1);
  }

  static #failure(id: string, reason: string): MessageResponse {
    return { id, completed: true, error: new Error(reason) };
  }

  static #isRequest(message: unknown): message is Message {
    const { path, id } = (message ?? {}) as Partial<Message>;

    return typeof path === 'string' && typeof id === 'string';
  }
}
