import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { details } from '../../testing/custom-event';
import type { SizeChange } from './size-events';
import './size-events';

/** A ResizeObserver the test drives: `resize` reports a border-box size to the observers of a target */
class FakeResizeObserver {
  static readonly observers = new Set<FakeResizeObserver>();
  readonly targets = new Set<Element>();

  constructor(private readonly callback: (entries: { borderBoxSize: { inlineSize: number; blockSize: number }[] }[]) => void) {}

  static resize(target: EventTarget, inlineSize: number, blockSize: number): void {
    [...FakeResizeObserver.observers]
      .filter(observer => observer.targets.has(target as Element))
      .forEach(observer => observer.callback([{ borderBoxSize: [{ inlineSize, blockSize }] }]));
  }

  observe(target: Element): void {
    this.targets.add(target);
    FakeResizeObserver.observers.add(this);
  }

  disconnect(): void {
    FakeResizeObserver.observers.delete(this);
  }
}

describe('size events', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', FakeResizeObserver));
  afterEach(() => {
    vi.unstubAllGlobals();
    FakeResizeObserver.observers.clear();
  });

  it('fires the growth and shrinking of each axis, with the size before', () => {
    const target = new EventTarget();
    const inlineGrows = details<SizeChange>(target, 'tpinlinegrow');
    const blockShrinks = details<SizeChange>(target, 'tpblockshrink');

    FakeResizeObserver.resize(target, 100, 50);
    FakeResizeObserver.resize(target, 120, 50);
    FakeResizeObserver.resize(target, 120, 40);

    expect(inlineGrows).toEqual([{ inline: 120, block: 50, previous: { inline: 100, block: 50 } }]);
    expect(blockShrinks).toEqual([{ inline: 120, block: 40, previous: { inline: 120, block: 50 } }]);
  });

  it('does not fire for the first size', () => {
    const target = new EventTarget();
    const grows = details<SizeChange>(target, 'tpinlinegrow');

    FakeResizeObserver.resize(target, 100, 50);

    expect(grows).toEqual([]);
  });

  it('starts a later listener from the last size', () => {
    const target = new EventTarget();

    details<SizeChange>(target, 'tpblockgrow');
    FakeResizeObserver.resize(target, 100, 50);

    const shrinks = details<SizeChange>(target, 'tpinlineshrink');

    FakeResizeObserver.resize(target, 80, 50);

    expect(shrinks.map(({ inline, previous }) => [previous.inline, inline])).toEqual([[100, 80]]);
  });

  it('observes with one observer per element, and disconnects it with the last listener', () => {
    const target = new EventTarget();
    const controller = new AbortController();

    target.addEventListener('tpinlinegrow', () => undefined, { signal: controller.signal });
    target.addEventListener('tpblockgrow', () => undefined, { signal: controller.signal });

    expect(FakeResizeObserver.observers.size).toBe(1);

    controller.abort();

    expect(FakeResizeObserver.observers.size).toBe(0);
  });
});
