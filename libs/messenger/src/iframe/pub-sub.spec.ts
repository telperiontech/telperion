import { afterEach, describe, expect, it, vi } from 'vitest';
import { Observable } from 'rxjs';

import { Publish } from '../publish.decorator';
import { Subscribe } from '../subscribe.decorator';
import { CHANNEL_PATH_SPLITTER } from './channel-path-splitter';
import { IframeMessageClient } from './message-client';
import { IframeMessageHost } from './message-host';
import { IframeMessageService } from './message-service';

describe('Iframe pub/sub', () => {
  const channel = 'iframe-pub-sub-spec';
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

  /** An event from `source`, as its publisher would post it */
  function send(source: Window, topic: string, body: unknown, channelName = channel) {
    window.dispatchEvent(new MessageEvent('message', {
      data: { topic: `${channelName}${CHANNEL_PATH_SPLITTER}${topic}`, body, publisher: 'other' },
      source,
    }));
  }

  function record<T>(values$: Observable<T>): T[] {
    const values: T[] = [];

    values$.subscribe(value => values.push(value));

    return values;
  }

  /** Waits until the target frame promises resolved and the subscriptions listen */
  const settled = () => new Promise(resolve => setTimeout(resolve, 0));

  class Client extends IframeMessageClient {
    @Publish('stats')
    publish(_value: number): void {}

    @Subscribe('stats')
    stats(): Observable<number> {
      return null!;
    }
  }

  class Host extends IframeMessageHost {
    @Publish('stats')
    publish(_value: number): void {}

    @Subscribe('stats')
    stats(): Observable<number> {
      return null!;
    }
  }

  class Service extends IframeMessageService {
    @Publish('stats')
    publish(_value: number): void {}

    @Subscribe('stats')
    stats(): Observable<number> {
      return null!;
    }
  }

  it.each([
    ['client', (target: HTMLIFrameElement) => new Client(channel, target)],
    ['host', (target: HTMLIFrameElement) => {
      const host = new Host(channel, target);

      hosts.push(host);

      return host;
    }],
    ['service', (target: HTMLIFrameElement) => {
      const service = new Service(channel, target);

      hosts.push(service);

      return service;
    }],
  ] as const)('a %s with a target frame publishes to that frame, with the channel in the topic', async (_, create) => {
    const target = frame();

    create(target.element).publish(7);

    await vi.waitFor(() => expect(target.received).toEqual([
      { topic: `${channel}${CHANNEL_PATH_SPLITTER}stats`, body: 7, publisher: expect.any(String) },
    ]));
  });

  it('a host without a target frame publishes to window.parent, like a client', async () => {
    // The spec itself runs in a frame of the test runner, so window.parent is the runner's window
    const posted = vi.spyOn(window.parent, 'postMessage');
    const host = new Host(channel);

    hosts.push(host);
    host.publish(1);

    await vi.waitFor(() => expect(posted).toHaveBeenCalledWith(
      { topic: `${channel}${CHANNEL_PATH_SPLITTER}stats`, body: 1, publisher: expect.any(String) },
      '*',
    ));
    posted.mockRestore();
  });

  it('does not receive its own events', async () => {
    const target = frame();
    const host = new Host(channel, target.element);

    hosts.push(host);

    const echoed = record(host.stats());

    await settled();
    // What a transport returning the host's own event would look like
    host.publish(1);
    await vi.waitFor(() => expect(target.received).toHaveLength(1));
    window.dispatchEvent(new MessageEvent('message', { data: target.received[0], source: target.window }));

    await settled();
    expect(echoed).toEqual([]);
  });

  it('with a target frame, receives the events of that frame only', async () => {
    const target = frame();
    const other = frame();
    const host = new Host(channel, target.element);
    const client = new Client(channel, target.element);

    hosts.push(host);

    const atHost = record(host.stats());
    const atClient = record(client.stats());

    await settled();
    send(other.window, 'stats', 1);
    send(target.window, 'stats', 2);

    await vi.waitFor(() => {
      expect(atHost).toEqual([2]);
      expect(atClient).toEqual([2]);
    });
  });

  it('without a target frame, receives the events of any window, on its channel only', async () => {
    const first = frame();
    const second = frame();
    const host = new Host(channel);

    hosts.push(host);

    const received = record(host.stats());

    await settled();
    send(first.window, 'stats', 1);
    send(second.window, 'stats', 2);
    send(first.window, 'stats', 3, 'another-channel');
    send(first.window, 'other-topic', 4);

    await vi.waitFor(() => expect(received).toEqual([1, 2]));
  });

  it('stops receiving events once the host is terminated', async () => {
    const source = frame();
    const host = new Host(channel);
    const received = record(host.stats());

    await settled();
    send(source.window, 'stats', 1);
    host.terminate();
    await settled();
    send(source.window, 'stats', 2);

    await settled();
    expect(received).toEqual([1]);
  });

  it('follows the frame of a new initialize()', async () => {
    const first = frame();
    const second = frame();
    const client = new Client(channel, first.element);

    client.initialize(second.element);
    client.publish(5);

    await vi.waitFor(() => expect(second.received).toHaveLength(1));
    expect(first.received).toEqual([]);
  });
});
