import { BehaviorSubject, EMPTY, lastValueFrom, Observable, Subject } from 'rxjs';
import { filter, switchMap, take, takeUntil, tap, throwIfEmpty } from 'rxjs/operators';

import { MessageResponse } from '../message-response.type';
import { Message } from '../message.interface';
import { DEFAULT_CHANNEL_NAME } from './channel';
import { ElectronOptions } from './options';
import { ElectronPort, failure, isRequest, isResponse, pagePorts, windowPorts } from './port';

/**
 * One side's connection to the other on one channel, shared by every client, host and service of that side
 *
 * In a page the other side is always there. In the main process it is the page the window shows: it comes when the
 * page connects, and goes when the page is closed, reloaded or crashes.
 */
export class ElectronConnection {
  /** By the window, or the page itself, and the channel's name */
  static readonly #connections = new WeakMap<object, Map<string, { connection: ElectronConnection; origin?: string }>>();

  /** The other side; `null` while there is none. Completes once there will be none again */
  readonly #port$ = new BehaviorSubject<ElectronPort | null>(null);
  readonly #message$ = new Subject<unknown>();
  readonly #failure$ = new Subject<MessageResponse>();
  readonly #gone$ = new Subject<void>();
  /** The ids of the requests sent to the other side and not answered yet */
  readonly #sent = new Set<string>();
  readonly #listening = new Set<(path: string) => boolean>();

  /** What the other side sends: requests, responses and events */
  readonly message$ = this.#message$.asObservable();
  /** The errors of the requests the other side went away with */
  readonly failure$ = this.#failure$.asObservable();
  /** Emits when the other side has gone */
  readonly gone$ = this.#gone$.asObservable();

  private constructor(ports$: Observable<ElectronPort | null>) {
    this.#message$.pipe(filter(isResponse), filter(({ completed }) => completed)).subscribe(({ id }) => this.#sent.delete(id));
    this.#message$.pipe(
      filter(isRequest),
      filter(({ path }) => ![...this.#listening].some(listensTo => listensTo(path))),
    ).subscribe(({ id, path }) => this.post(failure(id, `Nothing listens on "${path}"`)));

    ports$.pipe(
      // The page before is gone when the next one connects, even if its port has yet to close
      switchMap(port => port ? this.#messagesOf(port) : EMPTY),
    ).subscribe({
      next: message => this.#message$.next(message),
      complete: () => this.#port$.complete(),
    });
  }

  /**
   * The connection for the options, made with the first client, host or service that asks for it
   *
   * @throws Error when another one gave the same window and name another origin
   */
  static of(options: ElectronOptions = {}): ElectronConnection {
    const { window, origin, name = DEFAULT_CHANNEL_NAME } = options;
    const owner = window?.webContents ?? globalThis;
    const named = ElectronConnection.#connections.get(owner) ?? new Map<string, { connection: ElectronConnection; origin?: string }>();
    const entry = named.get(name) ?? { origin, connection: new ElectronConnection(options.window ? windowPorts(name, options) : pagePorts(name)) };

    if (entry.origin !== origin) {
      throw new Error(`The window's channel "${name}" is already open for ${entry.origin}, not for ${origin}`);
    }

    ElectronConnection.#connections.set(owner, named.set(name, entry));

    return entry.connection;
  }

  /** Sends to the other side, if there is one */
  post(message: unknown): void {
    this.#port$.value?.post(message);
  }

  /** Sends a request, once there is another side; rejects when there will be none, or the body cannot be copied */
  async request(message: Message): Promise<void> {
    await lastValueFrom(this.#port$.pipe(
      filter(port => port !== null),
      take(1),
      throwIfEmpty(() => new Error('The window is closed')),
      tap(port => {
        port.post(message);
        this.#sent.add(message.id);
      }),
    ));
  }

  /**
   * Announces a host: a request no host listens to is answered with an error
   *
   * @param listensTo Whether the host answers requests on a path
   * @returns Takes the host back
   */
  listen(listensTo: (path: string) => boolean): () => void {
    this.#listening.add(listensTo);

    return () => void this.#listening.delete(listensTo);
  }

  /** The messages of one page, which is the other side for as long as it is there */
  #messagesOf(port: ElectronPort): Observable<unknown> {
    return port.message$.pipe(
      takeUntil(port.closed$),
      tap({
        subscribe: () => this.#port$.next(port),
        finalize: () => {
          const unanswered = [...this.#sent];

          this.#sent.clear();
          this.#port$.next(null);
          unanswered.forEach(id => this.#failure$.next(failure(id, 'The page went away before it answered')));
          this.#gone$.next();
        },
      }),
    );
  }
}
