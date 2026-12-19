import { Observable } from 'rxjs';
import { share } from 'rxjs/operators';

import { MessageClient } from '../message-client';
import { MessageResponse } from '../message-response.type';
import { Message } from '../message.interface';
import { GET_NEW_ID, RESPONSES$, SEND } from '../selectors';
import { DEFAULT_CONNECTION_NAME } from './default-connection-name';

const PORT = Symbol('Port');

interface Connection {
  port: chrome.runtime.Port;
  responses: Observable<MessageResponse>;
}

/**
 * Sends requests from any extension context (a content script, a popup, an offscreen document) to the {@link ChromeMessageHost} of the extension,
 * over a `chrome.runtime` port named `name`. Clients with the same name share one port.
 */
export class ChromeMessageClient extends MessageClient {
  private static readonly connections: { [key: string]: Connection } = {};

  public [RESPONSES$]: Observable<MessageResponse>;
  private [PORT]: chrome.runtime.Port;

  constructor(name = DEFAULT_CONNECTION_NAME) {
    super();

    if (!(name in ChromeMessageClient.connections)) {
      const port = chrome.runtime.connect({ name });
      const responses = new Observable<MessageResponse>(subscriber => {
        port.onMessage.addListener((message: MessageResponse) => {
          subscriber.next(message);
        });
      }).pipe(share());

      ChromeMessageClient.connections[name] = { port, responses };
    }

    this[PORT] = ChromeMessageClient.connections[name].port;
    this[RESPONSES$] = ChromeMessageClient.connections[name].responses;
  }

  public [SEND]<T>(message: Message<T>) {
    this[PORT].postMessage(message);
  }

  /** A random UUID: unique across every context of the extension */
  protected [GET_NEW_ID](): string {
    return crypto.randomUUID();
  }
}
