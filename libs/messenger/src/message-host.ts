import { defer, from, Observable, of, Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';

import { MessageEndpoint } from './message-endpoint';
import { ListenerStorage } from './listener-storage.type';
import { SuccessfulMessageResponse } from './message-response.type';
import { Message } from './message.interface';
import { LISTEN, LISTENS_TO, MESSAGE_LISTENERS, RESPONSE, TERMINATE_MESSAGE$ } from './selectors';

/**
 * Message Host: answers requests with {@link Listen}, and publishes and subscribes to events like every
 * {@link MessageEndpoint}
 */
export abstract class MessageHost extends MessageEndpoint {
  /**
   * Message Terminator Subject
   *
   * Use `next(messageId)` method to terminate a message connection
   */
  protected readonly [TERMINATE_MESSAGE$] = new Subject<string>();

  /**
   * Run this method to start listening the requests
   */
  protected readonly [LISTEN] = (messages$: Observable<Message>): void => {
    for (const [path, listeners] of this.#getListeners()) {
      messages$
        .pipe(filter(({ path: messagePath }) => path === messagePath))
        .subscribe(({ body, id }) => {
          for (const listener of listeners) {
            // Deferred, so that a listener that throws answers with its error, as one that rejects does
            const result$ = defer((): Observable<unknown> => {
              const result = listener.call(this, body) as unknown;

              return result instanceof Promise ? from(result) : result instanceof Observable ? result : of(result);
            });

            result$.pipe(
              takeUntil(this[TERMINATE_MESSAGE$].pipe(filter(terminatedMessageId => terminatedMessageId === id))),
            ).subscribe({
              next: result => {
                this[RESPONSE]({ completed: false, id, body: result });
              },
              error: error => {
                this[RESPONSE]({ completed: true, id, error });
              },
              complete: () => {
                this[RESPONSE]({ completed: true, id });
              }
            });
          }
        });
    }
  };

  /**
   * Whether a listener of this host answers requests on `path`, for transports that refuse the others
   *
   * @param path The path of a request
   */
  protected [LISTENS_TO](path: string): boolean {
    return this.#getListeners().has(path);
  }

  /**
   * Build a reponse method to send the responses to the requests by using the communication methods of the platform
   *
   * @param message Incoming response message
   */
  protected abstract [RESPONSE]<T = any>(message: SuccessfulMessageResponse<T>): void;

  /**
   * All inherited listeners
   */
  #getListeners(): ListenerStorage {
    const map: ListenerStorage = new Map();
    let currentProto = (this as any)['__proto__' + ''];

    while (currentProto.constructor !== Object) {
      if (Reflect.ownKeys(currentProto.constructor).includes(MESSAGE_LISTENERS)) {
        for (const [key, handlers] of currentProto.constructor[MESSAGE_LISTENERS] as ListenerStorage) {
          map.set(key, [...(map.get(key) || []), ...handlers]);
        }
      }

      currentProto = currentProto.__proto__;
    }

    return map;
  }
}
