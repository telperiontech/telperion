import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { details, fakeBrowser, FRAME, FakeScroller } from '../../testing/custom-event';
import type { ScrollEdge, ScrollPosition, ScrollTurn } from './scroll-events';
import './scroll-events';
import { ScrollSource } from './scroll-source';

describe('scroll events', () => {
  beforeEach(fakeBrowser);
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** Scrolls, then lets the frame pass */
  function scroll(target: FakeScroller, left: number, top: number): void {
    target.scrollTo(left, top);
    vi.advanceTimersByTime(FRAME);
  }

  it('fires the direction of each axis once per frame, with the position', () => {
    const target = new FakeScroller();
    const down = details<ScrollPosition>(target, 'tpscrollblockend');
    const up = details<ScrollPosition>(target, 'tpscrollblockstart');
    const right = details<ScrollPosition>(target, 'tpscrollinlineend');

    target.scrollTo(0, 10);
    scroll(target, 0, 20);
    scroll(target, 30, 5);

    expect(down).toEqual([{ block: 20, inline: 0, range: { block: 900, inline: 900 } }]);
    expect(up.map(({ block }) => block)).toEqual([5]);
    expect(right.map(({ inline }) => inline)).toEqual([30]);
  });

  it('follows the writing mode and the direction', () => {
    const target = new FakeScroller({ writingMode: 'vertical-rl', direction: 'rtl' });
    const blockEnd = details<ScrollPosition>(target, 'tpscrollblockend');
    const inlineEnd = details<ScrollPosition>(target, 'tpscrollinlineend');

    scroll(target, -40, 0);
    scroll(target, -40, -10);

    expect(blockEnd.map(({ block }) => block)).toEqual([40]);
    expect(inlineEnd.map(({ inline }) => inline)).toEqual([10]);
  });

  it('reads a window by its scrolling element', () => {
    const scroller = new FakeScroller();
    const window = Object.assign(new EventTarget(), { document: { scrollingElement: scroller } });
    const down = details<ScrollPosition>(window, 'tpscrollblockend');

    scroller.scrollTop = 50;
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(FRAME);

    expect(down.map(({ block }) => block)).toEqual([50]);
  });

  it('fires a turn when an axis scrolls back', () => {
    const target = new FakeScroller();
    const turns = details<ScrollTurn>(target, 'tpscrollturn');

    scroll(target, 0, 10);
    scroll(target, 0, 20);
    scroll(target, 0, 15);
    scroll(target, 0, 15);
    scroll(target, 0, 30);

    expect(turns.map(({ axis, from, to, position }) => [axis, from, to, position.block])).toEqual([
      ['block', 'end', 'start', 15],
      ['block', 'start', 'end', 30],
    ]);
  });

  it('fires begin on the first scroll and stop after a quiet time', () => {
    const target = new FakeScroller();
    const begins = details<ScrollPosition>(target, 'tpscrollbegin');
    const stops = details<ScrollPosition>(target, 'tpscrollstop');

    target.scrollTo(0, 10);
    target.scrollTo(0, 20);
    vi.advanceTimersByTime(ScrollSource.STOP_DELAY);
    target.scrollTo(0, 30);

    expect(begins.map(({ block }) => block)).toEqual([10, 30]);
    expect(stops.map(({ block }) => block)).toEqual([20]);
  });

  it('stops on the native scrollend where there is one', () => {
    const target = Object.assign(new FakeScroller(), { onscrollend: null });
    const stops = details<ScrollPosition>(target, 'tpscrollstop');

    target.scrollTo(0, 10);
    vi.advanceTimersByTime(ScrollSource.STOP_DELAY * 2);
    target.dispatchEvent(new Event('scrollend'));

    expect(stops.map(({ block }) => block)).toEqual([10]);
  });

  it('fires an edge when scrolling reaches an end of an axis', () => {
    const target = new FakeScroller();
    const edges = details<ScrollEdge>(target, 'tpscrolledge');

    scroll(target, 0, 100);
    scroll(target, 0, 899.5);
    scroll(target, 0, 0);

    expect(edges.map(({ axis, edge }) => [axis, edge])).toEqual([['block', 'end'], ['block', 'start']]);
  });

  it('listens to scroll only while an event is listened', () => {
    const target = new FakeScroller();
    const add = vi.spyOn(target, 'addEventListener');
    const remove = vi.spyOn(target, 'removeEventListener');
    const controller = new AbortController();

    target.addEventListener('tpscrollblockend', () => undefined, { signal: controller.signal });
    target.addEventListener('tpscrollturn', () => undefined, { signal: controller.signal });
    controller.abort();

    const scrolls = (spy: typeof add) => spy.mock.calls.filter(([type]) => type === 'scroll').length;

    expect(scrolls(add)).toBeGreaterThan(0);
    expect(scrolls(remove)).toBe(scrolls(add));
  });
});
