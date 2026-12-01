import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IFRAME_SIZE_MESSAGE, type IframeSizeApply } from '@telperion/dom-utils/iframe-auto-size';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { IframeAutoSizeClientDirective } from './iframe-auto-size-client.directive';
import { IframeAutoSizeDirective } from './iframe-auto-size.directive';

const flush = () => new Promise<void>(resolve => setTimeout(resolve));
/** How `@telperion/messenger/iframe` joins the channel and the path of a message */
const CHANNEL_PATH_SPLITTER = '__messenger_channel_splitter__';

@Component({
  imports: [IframeAutoSizeDirective],
  template: `<iframe [tngIframeAutoSize]="channel()" [tngIframeAutoSizeApply]="apply()"></iframe>`,
})
class HostPage {
  readonly channel = signal('auth');
  readonly apply = signal<IframeSizeApply | undefined>(undefined);
}

@Component({
  imports: [IframeAutoSizeClientDirective],
  template: `<section [tngIframeAutoSizeClient]="channel()">content</section>`,
})
class FramedPage {
  readonly channel = signal('auth');
}

/** A ResizeObserver whose observations the test reports */
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];

  readonly observe = vi.fn();
  readonly disconnect = vi.fn();

  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }

  report(inlineSize: number, blockSize: number): void {
    this.callback([{ borderBoxSize: [{ inlineSize, blockSize }] } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
}

describe('IframeAutoSizeDirective', () => {
  async function render() {
    const fixture = TestBed.createComponent(HostPage);

    document.body.append(fixture.nativeElement);
    await fixture.whenStable();
    await flush();

    const frame = (fixture.nativeElement as HTMLElement).querySelector('iframe')!;

    vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => undefined);

    const receive = (channel: string, size: unknown) =>
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { id: 'size-1', path: `${channel}${CHANNEL_PATH_SPLITTER}${IFRAME_SIZE_MESSAGE}`, body: size },
          source: frame.contentWindow,
        }),
      );

    return { fixture, frame, receive };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes the reported size to the CSS variables of the frame', async () => {
    const { frame, receive, fixture } = await render();

    receive('auth', { width: 320, height: 480 });
    await flush();

    expect(frame.style.getPropertyValue('--iframe-height')).toBe('480px');
    expect(frame.style.getPropertyValue('--iframe-width')).toBe('320px');
    fixture.destroy();
  });

  it('listens on the new channel when it changes', async () => {
    const { frame, receive, fixture } = await render();

    fixture.componentInstance.channel.set('other');
    await fixture.whenStable();
    await flush();
    receive('auth', { width: 1, height: 1 });
    receive('other', { width: 2, height: 2 });
    await flush();

    expect(frame.style.getPropertyValue('--iframe-height')).toBe('2px');
    fixture.destroy();
  });

  it('applies with a custom apply', async () => {
    const { frame, receive, fixture } = await render();
    const apply = vi.fn();

    fixture.componentInstance.apply.set(apply);
    await fixture.whenStable();
    await flush();
    receive('auth', { width: 5, height: 6 });
    await flush();

    expect(apply).toHaveBeenCalledWith({ width: 5, height: 6 }, frame);
    fixture.destroy();
  });

  it('stops listening when destroyed', async () => {
    const { frame, receive, fixture } = await render();

    fixture.destroy();
    await flush();
    receive('auth', { width: 1, height: 1 });
    await flush();

    expect(frame.style.getPropertyValue('--iframe-height')).toBe('');
  });
});

describe('IframeAutoSizeClientDirective', () => {
  let post: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    FakeResizeObserver.instances = [];
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    // In a top-level jsdom window, `window.parent` is the window itself
    post = vi.spyOn(window, 'postMessage').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const paths = () => post.mock.calls.map(([message]) => (message as { path: string }).path);

  it('reports the size of its element to the parent on the channel', async () => {
    const fixture = TestBed.createComponent(FramedPage);

    await fixture.whenStable();
    await flush();
    FakeResizeObserver.instances.at(-1)!.report(300, 200);
    await flush();

    expect(post.mock.calls[0]![0]).toMatchObject({ path: `auth${CHANNEL_PATH_SPLITTER}${IFRAME_SIZE_MESSAGE}`, body: { width: 300, height: 200 } });
    fixture.destroy();
  });

  it('measures for the new channel when it changes, and stops the old measuring', async () => {
    const fixture = TestBed.createComponent(FramedPage);

    await fixture.whenStable();
    await flush();
    fixture.componentInstance.channel.set('other');
    await fixture.whenStable();
    await flush();

    const [first, second] = FakeResizeObserver.instances;

    expect(first!.disconnect).toHaveBeenCalled();
    second!.report(1, 1);
    await flush();

    expect(paths()).toEqual([`other${CHANNEL_PATH_SPLITTER}${IFRAME_SIZE_MESSAGE}`]);
    fixture.destroy();
  });

  it('stops measuring when destroyed', async () => {
    const fixture = TestBed.createComponent(FramedPage);

    await fixture.whenStable();
    await flush();
    fixture.destroy();

    expect(FakeResizeObserver.instances.at(-1)!.disconnect).toHaveBeenCalled();
  });
});
