import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable } from 'rxjs';

import { Publish } from '../publish.decorator';
import { Subscribe } from '../subscribe.decorator';
import { ChromeMessageClient } from './message-client';
import { ChromeMessageHost } from './message-host';

/**
 * Just enough of `chrome.events.Event` to add, remove and fire listeners
 */
class FakeEvent<T extends (...args: never[]) => void> {
  readonly listeners = new Set<T>();

  addListener(listener: T) {
    this.listeners.add(listener);
  }

  removeListener(listener: T) {
    this.listeners.delete(listener);
  }

  fire(...args: Parameters<T>) {
    [...this.listeners].forEach(listener => listener(...args));
  }
}

class FakePort {
  readonly onMessage = new FakeEvent<(message: unknown, port: chrome.runtime.Port) => void>();
  readonly onDisconnect = new FakeEvent<(port: chrome.runtime.Port) => void>();
  readonly postMessage = vi.fn();

  constructor(readonly name: string) {}

  send(message: unknown) {
    this.onMessage.fire(message, this as unknown as chrome.runtime.Port);
  }

  disconnect() {
    this.onDisconnect.fire(this as unknown as chrome.runtime.Port);
  }
}

function record<T>(values$: Observable<T>): T[] {
  const values: T[] = [];

  values$.subscribe(value => values.push(value));

  return values;
}

describe('Chrome pub/sub', () => {
  let onConnect: FakeEvent<(port: chrome.runtime.Port) => void>;
  let connected: FakePort[];

  beforeEach(() => {
    onConnect = new FakeEvent();
    connected = [];
    vi.stubGlobal('chrome', {
      runtime: {
        onConnect,
        connect: ({ name }: { name: string }) => {
          const port = new FakePort(name);

          connected.push(port);

          return port;
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('ChromeMessageHost', () => {
    const name = 'chrome-pub-sub-host-spec';

    class Host extends ChromeMessageHost {
      @Publish('stats')
      publish(_value: number): void {}

      @Subscribe('stats')
      stats(): Observable<number> {
        return null!;
      }
    }

    function connect(portName = name) {
      const port = new FakePort(portName);

      onConnect.fire(port as unknown as chrome.runtime.Port);

      return port;
    }

    it('publishes to every connected port of its name, also with no listener or subscriber', () => {
      const host = new Host(name);
      const first = connect();
      const second = connect();
      const other = connect('another-name');

      host.publish(3);

      const event = { topic: 'stats', body: 3, publisher: expect.any(String) };

      expect(first.postMessage).toHaveBeenCalledWith(event);
      expect(second.postMessage).toHaveBeenCalledWith(event);
      expect(other.postMessage).not.toHaveBeenCalled();
    });

    it('stops publishing to a port once it disconnects', () => {
      const host = new Host(name);
      const gone = connect();
      const kept = connect();

      gone.disconnect();
      host.publish(1);

      expect(gone.postMessage).not.toHaveBeenCalled();
      expect(kept.postMessage).toHaveBeenCalledTimes(1);
    });

    it('keeps publishing to the other ports when one fails', () => {
      const host = new Host(name);
      const broken = connect();
      const kept = connect();

      broken.postMessage.mockImplementation(() => {
        throw new Error('Attempting to use a disconnected port object');
      });

      expect(() => host.publish(1)).not.toThrow();
      expect(kept.postMessage).toHaveBeenCalledTimes(1);
    });

    it('receives the events of any port, without relaying them to the other ports', () => {
      const host = new Host(name);
      const received = record(host.stats());
      const first = connect();
      const second = connect();

      first.send({ topic: 'stats', body: 1, publisher: 'first' });
      second.send({ topic: 'stats', body: 2, publisher: 'second' });

      expect(received).toEqual([1, 2]);
      expect(first.postMessage).not.toHaveBeenCalled();
      expect(second.postMessage).not.toHaveBeenCalled();
    });
  });

  describe('ChromeMessageClient', () => {
    class Client extends ChromeMessageClient {
      @Publish('stats')
      publish(_value: number): void {}

      @Subscribe('stats')
      stats(): Observable<number> {
        return null!;
      }
    }

    it('publishes over its port', () => {
      const client = new Client('chrome-pub-sub-client-publish');

      client.publish(9);

      expect(connected[0].postMessage).toHaveBeenCalledWith({ topic: 'stats', body: 9, publisher: expect.any(String) });
    });

    it('receives the events of the host, on every client that shares the port', () => {
      const first = new Client('chrome-pub-sub-client-subscribe');
      const second = new Client('chrome-pub-sub-client-subscribe');
      const atFirst = record(first.stats());
      const atSecond = record(second.stats());

      connected[0].send({ topic: 'stats', body: 4, publisher: 'host' });

      expect(connected).toHaveLength(1);
      expect(atFirst).toEqual([4]);
      expect(atSecond).toEqual([4]);
    });
  });
});
