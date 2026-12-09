// @vitest-environment jsdom
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { IframeAutoSizeClient } from './iframe-auto-size-client';
import { IframeAutoSizeHost } from './iframe-auto-size-host';
import { IFRAME_SIZE_MESSAGE } from './iframe-size';

const flush = () => new Promise<void>(resolve => setTimeout(resolve));
/** How `@telperion/messenger/iframe` joins the channel and the path of a message */
const CHANNEL_PATH_SPLITTER = '__messenger_channel_splitter__';

/** A ResizeObserver whose observations the test reports */
class FakeResizeObserver {
  static last: FakeResizeObserver | undefined;

  readonly observe = vi.fn();
  readonly disconnect = vi.fn();

  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.last = this;
  }

  report(inlineSize: number, blockSize: number): void {
    const entry = { borderBoxSize: [{ inlineSize, blockSize }] } as unknown as ResizeObserverEntry;

    this.callback([entry], this as unknown as ResizeObserver);
  }
}

describe('IframeAutoSizeClient', () => {
  let post: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    // In a top-level jsdom window, `window.parent` is the window itself
    post = vi.spyOn(window, 'postMessage').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const sent = () => post.mock.calls.map(([message]) => message as { path: string; body: unknown });

  it('reports the size of the element on the channel, first and on every change', async () => {
    const controller = new AbortController();

    new IframeAutoSizeClient(document.body, { channel: 'auth', signal: controller.signal });
    await flush();
    FakeResizeObserver.last!.report(300, 200);
    await flush();
    FakeResizeObserver.last!.report(300, 240);
    await flush();

    expect(sent()).toEqual([
      expect.objectContaining({ path: `auth${CHANNEL_PATH_SPLITTER}${IFRAME_SIZE_MESSAGE}`, body: { width: 300, height: 200 } }),
      expect.objectContaining({ path: `auth${CHANNEL_PATH_SPLITTER}${IFRAME_SIZE_MESSAGE}`, body: { width: 300, height: 240 } }),
    ]);
    controller.abort();
  });

  it('stops measuring when the signal aborts', async () => {
    const controller = new AbortController();

    new IframeAutoSizeClient(document.body, { signal: controller.signal });
    await flush();
    controller.abort();
    FakeResizeObserver.last!.report(1, 1);
    await flush();

    expect(FakeResizeObserver.last!.disconnect).toHaveBeenCalled();
    expect(sent()).toEqual([]);
  });

  it('measures nothing without an element, and sends what setSize gets', async () => {
    FakeResizeObserver.last = undefined;

    const client = new IframeAutoSizeClient(undefined, { channel: 'outer' });

    client.setSize({ width: 10, height: 20 });
    await flush();

    expect(FakeResizeObserver.last).toBeUndefined();
    expect(sent()).toEqual([expect.objectContaining({ path: `outer${CHANNEL_PATH_SPLITTER}${IFRAME_SIZE_MESSAGE}`, body: { width: 10, height: 20 } })]);
  });
});

describe('IframeAutoSizeHost', () => {
  let frame: HTMLIFrameElement;
  let hosts: IframeAutoSizeHost[];

  beforeEach(() => {
    frame = document.createElement('iframe');
    document.body.append(frame);
    hosts = [];
  });

  afterEach(() => {
    hosts.forEach(host => host.terminate());
    frame.remove();
  });

  const host = (...args: ConstructorParameters<typeof IframeAutoSizeHost>) => {
    const created = new IframeAutoSizeHost(...args);

    hosts.push(created);

    return created;
  };
  /** A size message as the client in `source` sends it */
  const receive = (channel: string, size: unknown, source: Window | null = frame.contentWindow) =>
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { id: 'size-1', path: `${channel}${CHANNEL_PATH_SPLITTER}${IFRAME_SIZE_MESSAGE}`, body: size },
        source,
      }),
    );

  it('writes the size to the CSS variables of the frame by default', async () => {
    host(frame, { channel: 'auth' });
    await flush();
    vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => undefined);

    receive('auth', { width: 320, height: 480 });
    await flush();

    expect(frame.style.getPropertyValue('--iframe-width')).toBe('320px');
    expect(frame.style.getPropertyValue('--iframe-height')).toBe('480px');
  });

  it('applies the size with a custom apply, also for a lazy frame', async () => {
    const apply = vi.fn();

    host(() => frame, { channel: 'auth', apply });
    await flush();
    vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => undefined);

    receive('auth', { width: 1, height: 2 });
    await flush();

    expect(apply).toHaveBeenCalledWith({ width: 1, height: 2 }, frame);
  });

  it('answers without a body when apply returns something, e.g. the Observable of a relaying setSize', async () => {
    host(frame, { channel: 'auth', apply: () => of(undefined) });
    await flush();

    const answer = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => undefined);

    receive('auth', { width: 1, height: 2 });
    await flush();

    expect(answer).toHaveBeenCalled();
    answer.mock.calls.forEach(([message]) => expect((message as { body?: unknown }).body).toBeUndefined());
  });

  it('ignores other channels and other windows', async () => {
    const apply = vi.fn();

    host(frame, { channel: 'auth', apply });
    await flush();

    receive('other', { width: 1, height: 2 });
    receive('auth', { width: 1, height: 2 }, window);
    await flush();

    expect(apply).not.toHaveBeenCalled();
  });
});
