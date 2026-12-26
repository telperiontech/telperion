import { fromEvent, NEVER, Observable, of } from 'rxjs';
import { endWith, filter, map, takeUntil } from 'rxjs/operators';

import { MessageResponse } from '../message-response.type';
import { Message } from '../message.interface';
import { type ElectronBridge, electronChannel } from './channel';
import { ElectronEmitter, ElectronWindowOptions } from './options';

/** The way to the other side: one page's, for as long as the page is there */
export interface ElectronPort {
  /** Messages of the other side; start arriving with the subscription */
  message$: Observable<unknown>;
  /** Emits when the page has gone */
  closed$: Observable<unknown>;
  post(message: unknown): void;
}

/** The part of Electron's `MessagePortMain` in use */
interface MainPort extends ElectronEmitter {
  postMessage(message: unknown): void;
  start(): void;
  close(): void;
}

/** The part of Electron's `IpcMainEvent` in use: the frame is `null` once its page has gone */
interface ConnectEvent {
  senderFrame: { origin: string; parent: unknown } | null;
  ports: MainPort[];
}

/** Whether a message is a request: it may be anything, as a page may send anything */
export function isRequest(message: unknown): message is Message {
  const { path, id } = (message ?? {}) as Partial<Message>;

  return typeof path === 'string' && typeof id === 'string';
}

/** Whether a message is a response to a request */
export function isResponse(message: unknown): message is MessageResponse {
  const { completed, id } = (message ?? {}) as Partial<MessageResponse>;

  return typeof completed === 'boolean' && typeof id === 'string';
}

/** The answer that ends a request with an error */
export function failure(id: string, reason: string): MessageResponse {
  return { id, completed: true, error: new Error(reason) };
}

/** A page's way to the main process, which is there as long as the page */
export function pagePorts(name: string): Observable<ElectronPort> {
  const bridge = (globalThis as unknown as Record<string, ElectronBridge>)[electronChannel(name)];

  return of({
    message$: new Observable(subscriber => bridge.listen(message => subscriber.next(message))),
    closed$: NEVER,
    post: message => bridge.post(message),
  });
}

/**
 * The ways to the pages a window shows, one after the other; `null`, and the end, once the window is closed.
 * Requests of a page of another origin, or of a frame inside a page, are answered here with an error.
 */
export function windowPorts(name: string, { window: { webContents }, origin }: ElectronWindowOptions): Observable<ElectronPort | null> {
  return fromEvent(webContents.ipc, electronChannel(name), (event: ConnectEvent) => event).pipe(
    filter(({ ports }) => ports.length > 0),
    map(({ senderFrame, ports: [port] }) => ({
      port: mainPort(port),
      accepted: senderFrame?.origin === origin && senderFrame.parent === null,
    })),
    filter(({ port, accepted }) => accepted || refuse(port)),
    map(({ port }) => port),
    takeUntil(fromEvent(webContents, 'destroyed')),
    endWith(null),
  );
}

function mainPort(port: MainPort): ElectronPort {
  return {
    message$: new Observable(subscriber => {
      const subscription = fromEvent(port, 'message', ({ data }: { data: unknown }) => data).subscribe(subscriber);

      port.start();

      return () => (subscription.unsubscribe(), port.close());
    }),
    closed$: fromEvent(port, 'close'),
    post: message => port.postMessage(message),
  };
}

/** Answers every request of the page with an error, for as long as the page is there */
function refuse({ message$, closed$, post }: ElectronPort): false {
  message$.pipe(takeUntil(closed$), filter(isRequest)).subscribe(({ id }) => post(failure(id, 'The main process does not accept this page')));

  return false;
}
