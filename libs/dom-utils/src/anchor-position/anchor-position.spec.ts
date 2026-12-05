// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { anchorPosition } from './anchor-position';
import type { AnchorPlacement } from './anchor-placement';

/** A ResizeObserver whose notifications the test triggers */
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];

  readonly observe = vi.fn();
  readonly disconnect = vi.fn();

  constructor(readonly notify: () => void) {
    FakeResizeObserver.instances.push(this);
  }
}

describe('anchorPosition', () => {
  const below: AnchorPlacement = { inline: { floating: 'start', anchor: 'start' }, block: { floating: 'start', anchor: 'end' } };
  let anchor: HTMLElement;
  let floating: HTMLElement;
  let anchorTop: number;

  beforeEach(() => {
    FakeResizeObserver.instances = [];
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    anchorTop = 100;
    anchor = document.createElement('button');
    floating = document.createElement('div');
    document.body.append(anchor, floating);
    vi.spyOn(anchor, 'getBoundingClientRect').mockImplementation(() => ({ left: 50, top: anchorTop, width: 80, height: 30 }) as DOMRect);
    vi.spyOn(floating, 'offsetWidth', 'get').mockReturnValue(40);
    vi.spyOn(floating, 'offsetHeight', 'get').mockReturnValue(20);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000);
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('yields the current position first', async () => {
    const positions = anchorPosition(floating, anchor, below);

    expect((await positions.next()).value).toMatchObject({ x: 50, y: 130 });
    await positions.return();
  });

  it('observes both elements and follows a resize', async () => {
    const positions = anchorPosition(floating, anchor, below);
    await positions.next();

    const [observer] = FakeResizeObserver.instances;

    expect(observer.observe).toHaveBeenCalledWith(floating);
    expect(observer.observe).toHaveBeenCalledWith(anchor);

    anchorTop = 200;
    observer.notify();
    expect((await positions.next()).value).toMatchObject({ y: 230 });
    await positions.return();
  });

  it('follows a scroll anywhere in the page', async () => {
    const positions = anchorPosition(floating, anchor, below);
    await positions.next();

    anchorTop = 60;
    document.body.dispatchEvent(new Event('scroll'));
    expect((await positions.next()).value).toMatchObject({ y: 90 });
    await positions.return();
  });

  it('disconnects when it ends', async () => {
    const controller = new AbortController();
    const positions = anchorPosition(floating, anchor, below, { signal: controller.signal });
    await positions.next();

    controller.abort();
    expect(FakeResizeObserver.instances[0].disconnect).toHaveBeenCalled();
    expect((await positions.next()).done).toBe(true);
  });
});
