import { Observable } from 'rxjs';
import { filter, map, mergeMap, share, takeUntil, toArray } from 'rxjs/operators';

import { MessageHost } from '../message-host';
import { SuccessfulMessageResponse } from '../message-response.type';
import { Message } from '../message.interface';
import { DEFAULT_CONNECTION_NAME } from './default-connection-name';
import { LISTEN, RESPONSE, TERMINATE_MESSAGE$ } from '../selectors';

/**
 * Answers the requests of the {@link ChromeMessageClient}s that connect to a `chrome.runtime` port named `name`,
 * usually in the extension's background script. Any extension context can connect: content scripts, popups,
 * options pages and offscreen documents.
 */
export class ChromeMessageHost extends MessageHost {
  private static readonly PORT_IDENTIFIER = 'portIdentifier';

  /** The connected ports, each under a key of its own: a tab, a popup or an offscreen document alike */
  #ports = new Map<string, chrome.runtime.Port>();

  constructor(name = DEFAULT_CONNECTION_NAME) {
    super();

    this[LISTEN](ChromeMessageHost.#eventOf(chrome.runtime.onConnect).pipe(
      filter(port => port.name === name),
      mergeMap(port => this.#requestsOf(port)),
      share(),
    ));
  }

  protected [RESPONSE](message: SuccessfulMessageResponse): void {
    const [messageId, portId] = message.id.split(`&${ChromeMessageHost.PORT_IDENTIFIER}=`);

    message.id = messageId;

    this.#ports.get(portId)?.postMessage(message);
  }

  /**
   * Requests of a port, with ids that name the port, until the port disconnects.
   * Every port gets its own key (`crypto.randomUUID()`), so ports without a tab are answered too,
   * and two ports of one tab (two frames) do not share one.
   * On disconnect, stops the handlers of every request the port sent.
   */
  #requestsOf(port: chrome.runtime.Port): Observable<Message> {
    const portId = crypto.randomUUID();
    const requests$ = ChromeMessageHost.#eventOf(port.onMessage).pipe(
      map(message => ({ ...message, id: `${message.id}&${ChromeMessageHost.PORT_IDENTIFIER}=${portId}` })),
      takeUntil(ChromeMessageHost.#eventOf(port.onDisconnect)),
      share(),
    );

    this.#ports.set(portId, port);

    requests$.pipe(map(({ id }) => id), toArray()).subscribe(ids => {
      // Forget the port first, so stopped handlers do not answer to it
      this.#ports.delete(portId);

      ids.forEach(id => this[TERMINATE_MESSAGE$].next(id));
    });

    return requests$;
  }

  /**
   * First arguments of the calls of a `chrome.events.Event`'s listeners
   */
  static #eventOf<T>(event: chrome.events.Event<(value: T) => void>): Observable<T> {
    return new Observable<T>(subscriber => {
      const listener = (value: T) => subscriber.next(value);

      event.addListener(listener);

      return () => event.removeListener(listener);
    });
  }
}
