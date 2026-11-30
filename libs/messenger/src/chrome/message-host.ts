import { Observable } from 'rxjs';
import { filter, map, mergeMap, share, takeUntil, toArray } from 'rxjs/operators';

import { MessageHost } from '../message-host';
import { SuccessfulMessageResponse } from '../message-response.type';
import { Message } from '../message.interface';
import { DEFAULT_CONNECTION_NAME } from './default-connection-name';
import { LISTEN, RESPONSE, TERMINATE_MESSAGE$ } from '../selectors';

/**
 * Answers the requests of the {@link ChromeMessageClient}s that connect to a `chrome.runtime` port named `name`,
 * usually in the extension's background script
 */
export class ChromeMessageHost extends MessageHost {
  private static readonly PORT_IDENTIFIER = 'portIdentifier';

  #ports: {[key: string]: chrome.runtime.Port} = {};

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

    if (this.#ports[portId]) {
      this.#ports[portId].postMessage(message);
    }
  }

  /**
   * Requests of a port, with ids that name the tab, until the port disconnects.
   * On disconnect, stops the handlers of every request the port sent.
   */
  #requestsOf(port: chrome.runtime.Port): Observable<Message> {
    const tabId = String(port.sender!.tab!.id!);
    const requests$ = ChromeMessageHost.#eventOf(port.onMessage).pipe(
      map(message => ({ ...message, id: `${message.id}&${ChromeMessageHost.PORT_IDENTIFIER}=${tabId}` })),
      takeUntil(ChromeMessageHost.#eventOf(port.onDisconnect)),
      share(),
    );

    this.#ports[tabId] ??= port;

    requests$.pipe(map(({ id }) => id), toArray()).subscribe(ids => {
      // Forget the port first, so stopped handlers do not answer to it
      if (this.#ports[tabId] === port) {
        delete this.#ports[tabId];
      }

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
