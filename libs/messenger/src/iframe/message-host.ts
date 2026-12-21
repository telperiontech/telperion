import { uniqueId } from '@telperion/js-utils/unique-id';
import { noop } from '@telperion/js-utils/function/noop';
import { call } from '@telperion/js-utils/function/call';
import { promisify } from '@telperion/js-utils/promise/promisify';
import { timeout } from '@telperion/js-utils/promise/timeout';
import { NEVER } from '@telperion/js-utils/promise/never';
import { ReplaySubject, Subject } from 'rxjs';

import { EventMessage } from '../event-message.interface';
import { MessageHost } from '../message-host';
import { SuccessfulMessageResponse } from '../message-response.type';
import { Message } from '../message.interface';
import { CHANNEL_PATH_SPLITTER } from './channel-path-splitter';
import { DEFAULT_CHANNEL_NAME } from './default-channel-name';
import { EVENTS$, LISTEN, PUBLISH, RESPONSE, TERMINATE_MESSAGE$ } from '../selectors';
import { iframeEventsOf, postIframeEvent } from './iframe-events';
import { IFrameArg, IFramePromise, IFrameType } from './iframe.type';

const REQUESTS = Symbol('IframeMessageHost Requests');
const ROUTES = Symbol('IframeMessageHost Routes');
const HANDLER = Symbol('IframeMessageHost Handler');
const FRAMES = Symbol('IframeMessageHost Frames');

/**
 * Answers the requests of {@link IframeMessageClient}s on the channel `channelName`. With `targetFrame`, only
 * that frame's requests are answered; without it, requests from any window are, and a listener receives
 * `{ data, sender }` (the request body and the sending window) instead of the bare body.
 *
 * Each request is routed by a key of the host's own, to the window that sent it and with the id that window gave
 * it, so two windows may use the same ids. The route lives while the request does: it is forgotten when the
 * request completes, and a request whose window has closed is stopped at its next response.
 *
 * Events follow the client's rule, since they have no request to answer: they go to `targetFrame`'s window when one
 * is given, to `window.parent` otherwise, and are received from `targetFrame`'s window only, or from any window.
 */
export class IframeMessageHost extends MessageHost {
  private [REQUESTS] = new Subject<Message>();
  /** The requests in flight: the host's key of each → the window that sent it and the id that window gave */
  private [ROUTES] = new Map<string, readonly [Window, string]>();

  #deinitialize = Promise.resolve(noop);
  /** The target frame of each `initialize()`; one that never resolves after `terminate()` */
  private [FRAMES] = new ReplaySubject<IFramePromise>(1);

  protected [EVENTS$] = iframeEventsOf(this[FRAMES], () => this.channelName);

  constructor(
    private channelName = DEFAULT_CHANNEL_NAME,
    targetFrame?: IFrameArg
  ) {
    super();

    IframeMessageHost.prototype.initialize.call(this, targetFrame);

    this[LISTEN](this[REQUESTS]);
  }

  initialize(targetFrame: IFrameArg): void {
    const frame$ = Promise.race([
      this.#deinitialize,
      timeout(5000, noop)
    ])
      .then(call)
      .then(() => {
        const _frame = typeof targetFrame === 'function' ? targetFrame() : targetFrame;

        return promisify(_frame);
      });

    this[FRAMES].next(frame$);
    this.#deinitialize = frame$
      .then(frame => {
        const handler = this[HANDLER](frame);
        window.addEventListener('message', handler);

        return () => {
          window.removeEventListener('message', handler);
        };
      });
  }

  public terminate(): void {
    this.#deinitialize.then(call).catch(noop);
    this[FRAMES].next(NEVER);
  }

  protected [PUBLISH](event: EventMessage) {
    return postIframeEvent(this[FRAMES], this.channelName, event);
  }

  protected [RESPONSE](message: SuccessfulMessageResponse): void {
    const key = message.id;

    [this[ROUTES].get(key)]
      .filter(route => route !== undefined)
      .forEach(([source, id]) => {
        const closed = source.closed === true;

        [key].filter(() => message.completed === true || closed).forEach(ended => this[ROUTES].delete(ended));

        return closed
          ? this[TERMINATE_MESSAGE$].next(key)
          : source.postMessage({ ...message, id }, '*');
      });
  }

  private [HANDLER] = (targetFrame: IFrameType) => ({ data, source }: MessageEvent<Message>) => {
    if (!data || typeof data !== 'object' || !data.path || typeof data.id === 'undefined') {
      return;
    }

    if (targetFrame && targetFrame.contentWindow !== source) {
      return;
    }

    const [channel, path] = data.path.split(CHANNEL_PATH_SPLITTER);

    if (channel !== this.channelName) {
      return;
    }

    const key = uniqueId('messenger-iframe-request') as string;

    this[ROUTES].set(key, [source as Window, data.id]);
    this[REQUESTS].next({
      body: targetFrame ? data.body : { data: data.body, sender: source },
      id: key,
      path,
    });
  };
}
