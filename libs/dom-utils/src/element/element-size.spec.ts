// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { elementSize } from './element-size';

/** A ResizeObserver whose observations the test reports */
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];

  readonly observe = vi.fn((_element: Element, options?: ResizeObserverOptions) => {
    this.options = options;
  });
  readonly disconnect = vi.fn();
  options: ResizeObserverOptions | undefined;

  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }

  report(inlineSize: number, blockSize: number): void {
    const size = [{ inlineSize, blockSize }];
    const entry = { borderBoxSize: size, contentBoxSize: size, devicePixelContentBoxSize: size, contentRect: { width: 0, height: 0 } };

    this.callback([entry as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
}

const observer = () => FakeResizeObserver.instances.at(-1)!;

describe('elementSize', () => {
  beforeEach(() => {
    FakeResizeObserver.instances = [];
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('yields the current size first, then each change', async () => {
    const sizes = elementSize(document.body);
    const first = sizes.next();

    observer().report(100, 50);
    expect((await first).value).toEqual({ width: 100, height: 50 });

    observer().report(120, 60);
    expect((await sizes.next()).value).toEqual({ width: 120, height: 60 });
    await sizes.return();
  });

  it('keeps only the latest size while the loop is busy', async () => {
    const sizes = elementSize(document.body);
    const first = sizes.next();

    observer().report(1, 1);
    await first;
    observer().report(2, 2);
    observer().report(3, 3);

    expect((await sizes.next()).value).toEqual({ width: 3, height: 3 });
    await sizes.return();
  });

  it('observes the border box by default, or the given box', async () => {
    const sizes = elementSize(document.body);
    const pending = sizes.next();

    expect(observer().options).toEqual({ box: 'border-box' });
    await sizes.return();
    await pending;

    const content = elementSize(document.body, { box: 'content-box' });
    const next = content.next();

    expect(observer().options).toEqual({ box: 'content-box' });
    await content.return();
    await next;
  });

  it('falls back to the content rect when the box size is missing', async () => {
    const sizes = elementSize(document.body);
    const first = sizes.next();
    const entry = { contentRect: { width: 7, height: 8 } } as unknown as ResizeObserverEntry;

    (observer() as unknown as { callback: ResizeObserverCallback }).callback([entry], {} as ResizeObserver);

    expect((await first).value).toEqual({ width: 7, height: 8 });
    await sizes.return();
  });

  it('disconnects at once when the signal aborts, even while the loop is busy', async () => {
    const controller = new AbortController();
    const sizes = elementSize(document.body, { signal: controller.signal });
    const first = sizes.next();

    observer().report(1, 1);
    await first;
    controller.abort();

    expect(observer().disconnect).toHaveBeenCalled();
    await expect(sizes.next()).resolves.toEqual({ done: true, value: undefined });
  });

  it('ends a pending next() on return(), and disconnects', async () => {
    const sizes = elementSize(document.body);
    const pending = sizes.next();

    await sizes.return();

    await expect(pending).resolves.toEqual({ done: true, value: undefined });
    expect(observer().disconnect).toHaveBeenCalled();
  });

  it('disconnects on break', async () => {
    setTimeout(() => observer().report(1, 1));

    for await (const _ of elementSize(document.body)) {
      break;
    }

    expect(observer().disconnect).toHaveBeenCalled();
  });
});
