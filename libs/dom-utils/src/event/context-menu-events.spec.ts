import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { details } from '../../testing/event';
import type { ContextMenuRequest } from './context-menu-events';
import './context-menu-events';

describe('tpcontextmenu', () => {
  let view: EventTarget;

  beforeEach(() => {
    vi.useFakeTimers();
    view = new EventTarget();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const event = (type: string, init: Partial<PointerEvent> = {}): Event =>
    Object.assign(new Event(type, { cancelable: true }), { clientX: 30, clientY: 40, isPrimary: true, pointerType: 'mouse', view, ...init });
  const requests = (target: EventTarget): ContextMenuRequest[] => details<ContextMenuRequest>(target, 'tpcontextmenu');
  const ios = (supported: boolean): void => {
    vi.stubGlobal('CSS', { supports: (property: string) => supported && property === '-webkit-touch-callout' });
  };

  describe('from the browser', () => {
    beforeEach(() => ios(false));

    it('is at the pointer, and prevents the browser menu', () => {
      const target = new EventTarget();
      const seen = requests(target);
      const native = event('contextmenu');

      target.dispatchEvent(event('pointerdown'));
      target.dispatchEvent(native);
      expect(seen).toMatchObject([{ source: 'pointer', x: 30, y: 40, event: native }]);
      expect(native.defaultPrevented).toBe(false);
      seen[0]?.prevent();
      expect(native.defaultPrevented).toBe(true);
    });

    it('is below the focused element for the keyboard', () => {
      const target = Object.assign(new EventTarget(), { getBoundingClientRect: () => ({ left: 5, bottom: 60 }) });
      const seen = requests(target);

      target.dispatchEvent(event('pointerdown'));
      target.dispatchEvent(event('keydown'));
      target.dispatchEvent(event('contextmenu', { clientX: 0, clientY: 0 }));
      expect(seen).toMatchObject([{ source: 'keyboard', x: 5, y: 60 }]);
    });

    it('tells a finger from a mouse', () => {
      const target = new EventTarget();
      const seen = requests(target);

      target.dispatchEvent(event('pointerdown', { pointerType: 'touch' }));
      target.dispatchEvent(event('contextmenu'));
      expect(seen).toMatchObject([{ source: 'touch' }]);
    });

    it('makes none of its own from a long press', () => {
      const target = new EventTarget();
      const seen = requests(target);

      target.dispatchEvent(event('pointerdown', { pointerType: 'touch' }));
      vi.advanceTimersByTime(2000);
      expect(seen).toEqual([]);
    });
  });

  describe('from a long press on iOS', () => {
    beforeEach(() => ios(true));

    const press = (target: EventTarget, init: Partial<PointerEvent> = {}): void => {
      target.dispatchEvent(event('pointerdown', { pointerType: 'touch', ...init }));
    };

    it('comes after the finger rested', () => {
      const target = new EventTarget();
      const seen = requests(target);

      press(target, { composedPath: () => [target, view] });
      vi.advanceTimersByTime(499);
      expect(seen).toEqual([]);
      vi.advanceTimersByTime(1);
      expect(seen).toMatchObject([{ source: 'touch', x: 30, y: 40 }]);
      expect(seen[0]?.path).toEqual([target, view]);
    });

    it.each([
      ['lifts', 'pointerup', {}],
      ['is taken to scroll', 'pointercancel', {}],
      ['moves', 'pointermove', { clientX: 45 }],
    ])('does not come when the finger %s', (_what, type, init) => {
      const target = new EventTarget();
      const seen = requests(target);

      press(target);
      vi.advanceTimersByTime(300);
      view.dispatchEvent(event(type, init));
      vi.advanceTimersByTime(1000);
      expect(seen).toEqual([]);
    });

    it('allows a small movement', () => {
      const target = new EventTarget();
      const seen = requests(target);

      press(target);
      view.dispatchEvent(event('pointermove', { clientX: 34 }));
      vi.advanceTimersByTime(500);
      expect(seen).toHaveLength(1);
    });

    it('does not come for a mouse, nor for two fingers', () => {
      const target = new EventTarget();
      const seen = requests(target);

      press(target, { pointerType: 'mouse' });
      vi.advanceTimersByTime(1000);
      press(target);
      press(target, { isPrimary: false });
      vi.advanceTimersByTime(1000);
      expect(seen).toEqual([]);
    });

    it('drops the click of the lifted finger only when it is prevented', () => {
      const target = new EventTarget();
      const seen = requests(target);
      const lift = (): boolean => {
        const click = event('click');

        view.dispatchEvent(click);

        return click.defaultPrevented;
      };

      press(target);
      vi.advanceTimersByTime(500);
      expect(lift()).toBe(false);

      press(target);
      vi.advanceTimersByTime(500);
      seen[1]?.prevent();
      expect([lift(), lift()]).toEqual([true, false]);
    });

    it('leaves the click of the next press alone', () => {
      const target = new EventTarget();
      const seen = requests(target);
      const click = event('click');

      press(target);
      vi.advanceTimersByTime(500);
      seen[0]?.prevent();
      view.dispatchEvent(event('pointerdown'));
      view.dispatchEvent(click);
      expect(click.defaultPrevented).toBe(false);
    });
  });
});
