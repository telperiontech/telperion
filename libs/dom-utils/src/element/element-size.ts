import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { AbortableQueue } from '@telperion/js-utils/async-iterator/abortable-queue';

/**
 * The size of an element in CSS pixels (device pixels for `device-pixel-content-box`)
 */
export interface ElementSize {
  width: number;
  height: number;
}

/**
 * Options of {@link elementSize}
 */
export interface ElementSizeOptions {
  /**
   * Ends the iteration when aborted, even while it waits for the next change
   */
  signal?: AbortSignal;

  /**
   * Which box to measure
   *
   * @default 'border-box'
   */
  box?: ResizeObserverBoxOptions;
}

/**
 * Iterates the size of an element with `for await`, using a `ResizeObserver`.
 *
 * - The first value is the current size, then each change follows.
 * - Only the latest size is kept while the loop body runs, so a slow loop never falls behind.
 * - Aborting `signal`, `break` and `return()` end it at once and disconnect the observer.
 *
 * Sizes are read as `inlineSize` × `blockSize`, i.e. width × height in horizontal writing modes.
 *
 * ```ts
 * import { elementSize } from '@telperion/dom-utils/element/element-size';
 *
 * for await (const { width, height } of elementSize(panel, { signal })) {
 *   console.log(width, height);
 * }
 * ```
 *
 * @param element The element to measure
 * @param options The signal that ends the iteration, and the box to measure
 * @returns An async generator of sizes
 */
export function elementSize(element: Element, { signal, box = 'border-box' }: ElementSizeOptions = {}): AsyncGenerator<ElementSize, void, undefined> {
  return abortableGenerator(signal, ended => {
    const queue = new AbortableQueue<ElementSize>({ signal: ended, latestOnly: true });
    const observer = new ResizeObserver(entries => entries.forEach(entry => queue.push(sizeOf(entry, box))));

    // Disconnected at once when the iteration ends, even while the loop body runs
    ended.addEventListener('abort', () => observer.disconnect(), { once: true });
    observer.observe(element, { box });

    return queue;
  });
}

/**
 * The measured box of an entry, or its content rect where the browser does not report box sizes
 */
function sizeOf(entry: ResizeObserverEntry, box: ResizeObserverBoxOptions): ElementSize {
  const boxes = {
    'border-box': entry.borderBoxSize,
    'content-box': entry.contentBoxSize,
    'device-pixel-content-box': entry.devicePixelContentBoxSize,
  }[box];
  const [size] = boxes ?? [];

  return size ? { width: size.inlineSize, height: size.blockSize } : { width: entry.contentRect.width, height: entry.contentRect.height };
}
