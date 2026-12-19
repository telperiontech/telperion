import { afterEach, describe, expect, it, vi } from 'vitest';
import { Observable, Subject } from 'rxjs';

import { Listen } from '../listen.decorator';
import { Message } from '../message.interface';
import { CHANNEL_PATH_SPLITTER } from './channel-path-splitter';
import { IframeMessageHost } from './message-host';
import { UpcomingMessage } from './upcoming-message';

describe('IframeMessageHost', () => {
  const channel = 'iframe-message-host-spec';
  const frames: HTMLIFrameElement[] = [];
  const hosts: IframeMessageHost[] = [];

  afterEach(() => {
    hosts.splice(0).forEach(host => host.terminate());
    frames.splice(0).forEach(frame => frame.remove());
  });

  /** A same-origin frame, and the messages posted to its window */
  function frame() {
    const element = document.createElement('iframe');

    document.body.append(element);
    frames.push(element);

    const received: unknown[] = [];

    element.contentWindow!.addEventListener('message', ({ data }) => received.push(data));

    return { element, window: element.contentWindow!, received };
  }

  /** A request from `source`, as its client would post it */
  function send(source: Window, message: Message) {
    window.dispatchEvent(new MessageEvent('message', {
      data: { ...message, path: `${channel}${CHANNEL_PATH_SPLITTER}${message.path}` },
      source,
    }));
  }

  /** Waits until the host listens: it starts listening a few microtasks after it is created */
  function listening<T extends IframeMessageHost>(host: T): Promise<T> {
    hosts.push(host);

    return new Promise(resolve => setTimeout(() => resolve(host), 0));
  }

  it('answers each window with the ids it gave, when two windows use the same id', async () => {
    class Host extends IframeMessageHost {
      @Listen('ping')
      ping({ data }: UpcomingMessage<string>) {
        return `pong: ${data}`;
      }
    }

    await listening(new Host(channel));

    const first = frame();
    const second = frame();

    send(first.window, { id: '1', path: 'ping', body: 'a' });
    send(second.window, { id: '1', path: 'ping', body: 'b' });

    await vi.waitFor(() => {
      expect(first.received).toEqual([{ id: '1', completed: false, body: 'pong: a' }, { id: '1', completed: true }]);
      expect(second.received).toEqual([{ id: '1', completed: false, body: 'pong: b' }, { id: '1', completed: true }]);
    });
  });

  it('gives a listener the body and the sending window without a target frame', async () => {
    const senders: Window[] = [];

    class Host extends IframeMessageHost {
      @Listen('who')
      who({ sender }: UpcomingMessage<void>) {
        senders.push(sender);

        return true;
      }
    }

    await listening(new Host(channel));

    const sender = frame();

    send(sender.window, { id: '1', path: 'who', body: undefined });

    expect(senders).toEqual([sender.window]);
  });

  it('stops a request whose window has closed at its next response', async () => {
    const teardown = vi.fn();
    const values = new Subject<string>();

    class Host extends IframeMessageHost {
      @Listen('stream')
      stream() {
        return new Observable<string>(subscriber => {
          const subscription = values.subscribe(subscriber);

          return () => {
            subscription.unsubscribe();
            teardown();
          };
        });
      }
    }

    await listening(new Host(channel));

    const closing = frame();

    send(closing.window, { id: '1', path: 'stream', body: undefined });
    closing.element.remove();
    values.next('after close');

    expect(teardown).toHaveBeenCalledTimes(1);
  });

  it('keeps answering an open window after another one closed', async () => {
    const values = new Subject<string>();

    class Host extends IframeMessageHost {
      @Listen('stream')
      stream() {
        return values;
      }
    }

    await listening(new Host(channel));

    const closing = frame();
    const open = frame();

    send(closing.window, { id: '1', path: 'stream', body: undefined });
    send(open.window, { id: '1', path: 'stream', body: undefined });
    closing.element.remove();
    values.next('still here');

    await vi.waitFor(() => expect(open.received).toEqual([{ id: '1', completed: false, body: 'still here' }]));
  });

  it('answers only its target frame', async () => {
    class Host extends IframeMessageHost {
      @Listen('ping')
      ping(body: string) {
        return `pong: ${body}`;
      }
    }

    const target = frame();
    const other = frame();

    await listening(new Host(channel, target.element));

    send(other.window, { id: '1', path: 'ping', body: 'other' });
    send(target.window, { id: '1', path: 'ping', body: 'target' });

    await vi.waitFor(() => expect(target.received).toEqual([{ id: '1', completed: false, body: 'pong: target' }, { id: '1', completed: true }]));
    expect(other.received).toEqual([]);
  });
});
