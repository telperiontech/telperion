import { vi } from 'vitest';

/** The frame length of the faked `requestAnimationFrame` */
export const FRAME = 16;

/**
 * Fakes timers, `requestAnimationFrame` (a frame every {@link FRAME} ms) and `getComputedStyle`, which reads
 * `writingMode` and `direction` from the element itself. Undo with `vi.useRealTimers()` and `vi.unstubAllGlobals()`.
 */
export function fakeBrowser(): void {
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => setTimeout(() => callback(Date.now()), FRAME));
  vi.stubGlobal('cancelAnimationFrame', (handle: ReturnType<typeof setTimeout>) => clearTimeout(handle));
  vi.stubGlobal('getComputedStyle', (element: Partial<Styled>) => ({ writingMode: element.writingMode ?? 'horizontal-tb', direction: element.direction ?? 'ltr' }));
}

/** Writing mode and direction, as the faked `getComputedStyle` reads them */
export interface Styled {
  writingMode: string;
  direction: string;
}

/** An element that scrolls, for the scroll events */
export class FakeScroller extends EventTarget implements Styled {
  scrollTop = 0;
  scrollLeft = 0;
  scrollWidth = 1000;
  scrollHeight = 1000;
  clientWidth = 100;
  clientHeight = 100;
  writingMode = 'horizontal-tb';
  direction = 'ltr';

  constructor(styles: Partial<Styled> = {}) {
    super();
    Object.assign(this, styles);
  }

  /** Scrolls to a physical position and fires `scroll` */
  scrollTo(left: number, top: number): void {
    this.scrollLeft = left;
    this.scrollTop = top;
    this.dispatchEvent(new Event('scroll'));
  }
}

/** The `detail`s of the events of `type` a target dispatches */
export function details<D>(target: EventTarget, type: string, options?: AddEventListenerOptions): D[] {
  const received: D[] = [];

  target.addEventListener(type, event => received.push((event as CustomEvent<D>).detail), options);

  return received;
}
