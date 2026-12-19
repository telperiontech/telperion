import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable, Subject } from 'rxjs';

import { Listen } from '../listen.decorator';
import { Message } from '../message.interface';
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
  readonly onMessage = new FakeEvent<(message: Message, port: chrome.runtime.Port) => void>();
  readonly onDisconnect = new FakeEvent<(port: chrome.runtime.Port) => void>();
  readonly postMessage = vi.fn();
  readonly sender: chrome.runtime.MessageSender;

  /** A port of a tab, or with no `tabId` one of a context without a tab (a popup, an offscreen document) */
  constructor(readonly name: string, tabId?: number) {
    this.sender = tabId === undefined ? {} : { tab: { id: tabId } as chrome.tabs.Tab };
  }

  send(message: Message) {
    this.onMessage.fire(message, this as unknown as chrome.runtime.Port);
  }

  disconnect() {
    this.onDisconnect.fire(this as unknown as chrome.runtime.Port);
  }
}

describe('ChromeMessageHost', () => {
  const name = 'chrome-message-host-spec';
  let onConnect: FakeEvent<(port: chrome.runtime.Port) => void>;

  beforeEach(() => {
    onConnect = new FakeEvent();
    vi.stubGlobal('chrome', { runtime: { onConnect } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function connect(tabId?: number) {
    const port = new FakePort(name, tabId);

    onConnect.fire(port as unknown as chrome.runtime.Port);

    return port;
  }

  it('answers a request on the port of the tab, with the id the client sent', () => {
    class Host extends ChromeMessageHost {
      @Listen('echo')
      echo(value: string) {
        return value;
      }
    }

    new Host(name);

    const port = connect(1);

    port.send({ id: 'a', path: 'echo', body: 'hi' });

    expect(port.postMessage.mock.calls).toEqual([
      [{ id: 'a', completed: false, body: 'hi' }],
      [{ id: 'a', completed: true }],
    ]);
  });

  it('stops every open handler of a tab when its port disconnects', () => {
    const teardowns = new Map<string, ReturnType<typeof vi.fn>>();

    class Host extends ChromeMessageHost {
      @Listen('stream')
      stream(key: string) {
        return new Observable(() => {
          const teardown = vi.fn();

          teardowns.set(key, teardown);

          return teardown;
        });
      }
    }

    new Host(name);

    const tab1 = connect(1);
    const tab2 = connect(2);

    tab1.send({ id: 'a', path: 'stream', body: 'tab1-a' });
    tab1.send({ id: 'b', path: 'stream', body: 'tab1-b' });
    tab2.send({ id: 'a', path: 'stream', body: 'tab2-a' });

    tab1.disconnect();

    expect(teardowns.get('tab1-a')).toHaveBeenCalledTimes(1);
    expect(teardowns.get('tab1-b')).toHaveBeenCalledTimes(1);
    expect(teardowns.get('tab2-a')).not.toHaveBeenCalled();
    expect(tab1.postMessage).not.toHaveBeenCalled();
  });

  it('answers a context without a tab, such as an offscreen document', () => {
    class Host extends ChromeMessageHost {
      @Listen('echo')
      echo(value: string) {
        return value;
      }
    }

    new Host(name);

    const offscreen = connect();

    offscreen.send({ id: 'a', path: 'echo', body: 'hi' });

    expect(offscreen.postMessage.mock.calls).toEqual([
      [{ id: 'a', completed: false, body: 'hi' }],
      [{ id: 'a', completed: true }],
    ]);
  });

  it('answers two ports of one tab each on its own port', () => {
    class Host extends ChromeMessageHost {
      @Listen('echo')
      echo(value: string) {
        return value;
      }
    }

    new Host(name);

    const top = connect(1);
    const frame = connect(1);

    top.send({ id: 'a', path: 'echo', body: 'top' });
    frame.send({ id: 'a', path: 'echo', body: 'frame' });

    expect(top.postMessage.mock.calls).toEqual([
      [{ id: 'a', completed: false, body: 'top' }],
      [{ id: 'a', completed: true }],
    ]);
    expect(frame.postMessage.mock.calls).toEqual([
      [{ id: 'a', completed: false, body: 'frame' }],
      [{ id: 'a', completed: true }],
    ]);
  });

  it('keeps answering a tab\'s other port when one of its ports disconnects', () => {
    const values = new Map<string, Subject<string>>();

    class Host extends ChromeMessageHost {
      @Listen('stream')
      stream(key: string) {
        return values.set(key, new Subject<string>()).get(key)!;
      }
    }

    new Host(name);

    const top = connect(1);
    const frame = connect(1);

    top.send({ id: 'a', path: 'stream', body: 'top' });
    frame.send({ id: 'a', path: 'stream', body: 'frame' });

    frame.disconnect();
    values.get('top')!.next('still here');

    expect(top.postMessage.mock.calls).toEqual([[{ id: 'a', completed: false, body: 'still here' }]]);
    expect(frame.postMessage).not.toHaveBeenCalled();
  });
});
