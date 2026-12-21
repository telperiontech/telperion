import { uniqueId } from '@telperion/js-utils/unique-id';
import { noop } from '@telperion/js-utils/function/noop';
import { promisify } from '@telperion/js-utils/promise/promisify';
import { timeout } from '@telperion/js-utils/promise/timeout';
import { ReplaySubject, Subject } from 'rxjs';

import { EventMessage } from '../event-message.interface';
import { MessageClient } from '../message-client';
import { MessageResponse, SuccessfulMessageResponse } from '../message-response.type';
import { Message } from '../message.interface';
import { EVENTS$, GET_NEW_ID, PUBLISH, RESPONSES$, SEND } from '../selectors';
import { CHANNEL_PATH_SPLITTER } from './channel-path-splitter';
import { DEFAULT_CHANNEL_NAME } from './default-channel-name';
import { iframeEventsOf, postIframeEvent } from './iframe-events';
import { IFrameArg, IFramePromise, IFrameType } from './iframe.type';

const TARGET = Symbol('IframeMessageClient Target');
const FRAMES = Symbol('IframeMessageClient Frames');

/**
 * Sends requests over `window.postMessage` on the channel `channelName`: to `targetFrame`'s window when one
 * is given (a parent talking to a frame), to `window.parent` otherwise (a frame talking to its parent).
 *
 * Events go the same way. Events are received from `targetFrame`'s window when one is given, from any window
 * otherwise.
 */
export class IframeMessageClient extends MessageClient {
  public [RESPONSES$] = new Subject<MessageResponse>();
  private [TARGET] = Promise.resolve([undefined as IFrameType, noop] as const);
  /** The target frame of each `initialize()` */
  private [FRAMES] = new ReplaySubject<IFramePromise>(1);

  protected [EVENTS$] = iframeEventsOf(this[FRAMES], () => this.channelName);

  constructor(
    private channelName = DEFAULT_CHANNEL_NAME,
    targetFrame?: IFrameArg
  ) {
    super();

    IframeMessageClient.prototype.initialize.call(this, targetFrame);
  }

  initialize(target: IFrameArg): void {
    this[TARGET] = Promise.race([
      this[TARGET],
      timeout(5000, [null, noop] as const)
    ])
      .then(([_, deinitialize]) => deinitialize())
      .catch(noop)
      .then(() => {
        const frame = typeof target === 'function' ? target() : target;
        return promisify(frame);
      })
      .then((frame) => {
        const listener = ({ data, source }: MessageEvent<SuccessfulMessageResponse>) => {
          if (frame && source !== frame.contentWindow) return;

          if (!data
            || typeof data !== 'object'
            || typeof data.id === 'undefined'
            || typeof data.completed === 'undefined'
          ) {
            return;
          }

          this[RESPONSES$].next(data);
        };

        window.addEventListener('message', listener);

        return [frame, () => window.removeEventListener('message', listener)];
      });

    this[FRAMES].next(this[TARGET].then(([frame]) => frame));
  }

  public async [SEND]<T>(message: Message<T>) {
    message = { ...message, path: `${this.channelName}${CHANNEL_PATH_SPLITTER}${message.path}` };

    const [target] = await this[TARGET];

    if (target) {
      target.contentWindow!.postMessage(message, '*');
    } else {
      window.parent.postMessage(message, '*');
    }
  }

  protected [PUBLISH](event: EventMessage) {
    return postIframeEvent(this[FRAMES], this.channelName, event);
  }

  protected [GET_NEW_ID](): string {
    return uniqueId('messenger-iframe-message') as string;
  }
}
