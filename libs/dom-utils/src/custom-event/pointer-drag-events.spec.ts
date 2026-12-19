import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { details, fakeBrowser, FRAME, FakeScroller } from '../../testing/custom-event';
import type { PointerDrag } from './pointer-drag-events';
import './pointer-drag-events';

describe('pointer drag events', () => {
  beforeEach(fakeBrowser);
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const view = new EventTarget();

  /** A pointer event at a client position */
  function pointer(type: string, clientX: number, clientY: number, init: Partial<PointerEvent> = {}): Event {
    return Object.assign(new Event(type), { pointerId: 1, isPrimary: true, button: 0, clientX, clientY, view, ...init });
  }

  /** The phases and physical distances of the drags a target fires */
  function drags(target: EventTarget): (readonly [string, number, number])[] {
    const frames: (readonly [string, number, number])[] = [];

    ['start', 'move', 'end', 'cancel'].forEach(phase => target.addEventListener(`tppointerdrag${phase}`, event => {
      const { detail } = event as CustomEvent<PointerDrag>;

      frames.push([detail.phase, detail.x, detail.y]);
    }));

    return frames;
  }

  it('starts past the threshold, moves once per frame and ends on release', () => {
    const target = new FakeScroller();
    const frames = drags(target);

    target.dispatchEvent(pointer('pointerdown', 10, 10));
    view.dispatchEvent(pointer('pointermove', 12, 10));
    view.dispatchEvent(pointer('pointermove', 15, 10));
    view.dispatchEvent(pointer('pointermove', 20, 10));
    view.dispatchEvent(pointer('pointermove', 25, 12));
    vi.advanceTimersByTime(FRAME);
    view.dispatchEvent(pointer('pointermove', 30, 14));
    view.dispatchEvent(pointer('pointerup', 31, 14));
    vi.advanceTimersByTime(FRAME);

    expect(frames).toEqual([['start', 5, 0], ['move', 15, 2], ['move', 20, 4], ['end', 21, 4]]);
  });

  it('is no drag when released before the threshold', () => {
    const target = new FakeScroller();
    const frames = drags(target);

    target.dispatchEvent(pointer('pointerdown', 10, 10));
    view.dispatchEvent(pointer('pointermove', 12, 11));
    view.dispatchEvent(pointer('pointerup', 12, 11));
    view.dispatchEvent(pointer('pointermove', 40, 40));

    expect(frames).toEqual([]);
  });

  it('cancels on pointercancel', () => {
    const target = new FakeScroller();
    const frames = drags(target);

    target.dispatchEvent(pointer('pointerdown', 0, 0));
    view.dispatchEvent(pointer('pointermove', 0, 10));
    view.dispatchEvent(pointer('pointercancel', 0, 10));

    expect(frames).toEqual([['start', 0, 10], ['cancel', 0, 10]]);
  });

  it('follows only the pointer that went down, pressed with the main button', () => {
    const target = new FakeScroller();
    const frames = drags(target);

    target.dispatchEvent(pointer('pointerdown', 0, 0, { button: 2 }));
    view.dispatchEvent(pointer('pointermove', 20, 0, { button: 2 }));
    target.dispatchEvent(pointer('pointerdown', 0, 0));
    view.dispatchEvent(pointer('pointermove', 50, 0, { pointerId: 2 }));
    view.dispatchEvent(pointer('pointerup', 50, 0, { pointerId: 2 }));

    expect(frames).toEqual([]);
  });

  it('measures along the logical axes of the element', () => {
    const target = new FakeScroller({ writingMode: 'vertical-rl' });
    const starts = details<PointerDrag>(target, 'tppointerdragstart');

    target.dispatchEvent(pointer('pointerdown', 50, 50));
    view.dispatchEvent(pointer('pointermove', 40, 60));

    expect(starts.map(({ block, inline }) => ({ block, inline }))).toEqual([{ block: 10, inline: 10 }]);
  });

  it('stops listening to the pointer with the last listener', () => {
    const target = new FakeScroller();
    const add = vi.spyOn(target, 'addEventListener');
    const remove = vi.spyOn(target, 'removeEventListener');
    const controller = new AbortController();

    target.addEventListener('tppointerdragstart', () => undefined, { signal: controller.signal });
    target.addEventListener('tppointerdragend', () => undefined, { signal: controller.signal });
    controller.abort();

    const downs = (spy: typeof add) => spy.mock.calls.filter(([type]) => type === 'pointerdown').length;

    expect([downs(add), downs(remove)]).toEqual([1, 1]);
  });
});
