import { noop } from "@telperion/js-utils/function/noop";
import { call } from "@telperion/js-utils/function/call";
import { timeout } from "@telperion/js-utils/promise/timeout";
import { promisify } from "@telperion/js-utils/promise/promisify";
import { NEVER } from "@telperion/js-utils/promise/never";

import { CHANNEL_CONTROLLER } from "./channel-controller";
import { RTCConnectionArg } from "./rtc.type";
import { Subject } from "rxjs";

import { MessageResponse } from "../message-response.type";

interface InitializerConfig {
  context: any;
  selectors: {
    channel: symbol;
    channelOpen: symbol;
    /** A `Subject` that receives the channel promise of each initialization (for `readyState$`) */
    channels: symbol;
    deinit: symbol;
    emitter: symbol;
    /** A `Subject` that receives the events (`type: 'event'`) */
    events: symbol;
  };
  connection: RTCConnectionArg;
  channelName: string;
  channelId?: number;
  messageFilterType: 'request' | 'response';
  /** Called when the data channel fires `close`. */
  onClose?: () => void;
}

const INITIALIZATION_ERROR_TUPLE = [undefined, Promise.resolve(null)] as const;

export function initialize({
  context,
  selectors: { channel, channelOpen, channels, deinit, emitter, events },
  connection,
  channelName,
  channelId,
  messageFilterType,
  onClose = noop
}: InitializerConfig): void {
  const channelWithOpen = Promise.race([
    context[deinit],
    timeout(5000, noop)
  ])
    .then(call)
    .then(() => {
      const conn = typeof connection === 'function' ? connection() : connection;

      return promisify(conn);
    })
    .then(conn => {
      if (!conn) return INITIALIZATION_ERROR_TUPLE;

      return CHANNEL_CONTROLLER.getChannel(conn, channelName, channelId);
    })
    .catch(error => {
      console.error('Failed to initialize RTCMessageClient:', error);

      return INITIALIZATION_ERROR_TUPLE;
    })

  context[channel] = channelWithOpen.then(([dataChannel]) => dataChannel ?? NEVER);
  context[channelOpen] = channelWithOpen.then(([_, open]) => open).then(channel => channel ?? NEVER);
  context[channels].next(context[channel]);
  context[deinit] = channelWithOpen.then(([channel]) => {
    if (!channel) return noop;

    const listener = (event: MessageEvent) => {
      const data: MessageResponse & { type: 'response' | 'request' | 'event' } = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      // Each message type this side receives, and the subject it goes to; other types are not for this side
      const receivers: Partial<Record<string, Subject<unknown>>> = { [messageFilterType]: context[emitter], event: context[events] };

      receivers[data.type]?.next(data);
    };

    channel.addEventListener('message', listener);
    channel.addEventListener('close', onClose);

    return () => {
      channel.removeEventListener('message', listener);
      channel.removeEventListener('close', onClose);
      CHANNEL_CONTROLLER.close(channel);
    };
  });
}
