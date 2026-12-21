import { Observable } from 'rxjs';

import { MessageEndpoint } from './message-endpoint';
import { MessageResponse } from './message-response.type';
import { Message } from './message.interface';
import { GET_NEW_ID, RESPONSES$, SEND } from './selectors';

/**
 * Message Client: sends requests with {@link Request}, and publishes and subscribes to events like every
 * {@link MessageEndpoint}
 */
export abstract class MessageClient extends MessageEndpoint {
  /**
   * Emits all messages got from hosts
   */
  protected abstract readonly [RESPONSES$]: Observable<MessageResponse>;

  /**
   * Request decorators use this method to send messages
   *
   * @param message Message payload to send
   */
  protected abstract [SEND](message: Message): void | Promise<void>;

  /**
   * Request decorators use this method to get unique message id all accross the platform
   */
  protected abstract [GET_NEW_ID](): string;
}
