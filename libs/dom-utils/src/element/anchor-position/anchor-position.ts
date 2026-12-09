import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { AbortableQueue } from '@telperion/js-utils/async-iterator/abortable-queue';

import { placeAnchored } from '@telperion/dom-utils/element/anchor-position/anchor-placement';
import type { AnchoredPosition, AnchorLayout, AnchorPlacement } from '@telperion/dom-utils/element/anchor-position/anchor-placement';

/**
 * Options of {@link anchorPosition}
 */
export interface AnchorPositionOptions {
  /**
   * Ends the iteration when aborted, even while it waits for the next change
   */
  signal?: AbortSignal;
}

/**
 * Iterates the position of a floating element next to its anchor with `for await`: a fallback for
 * engines without CSS anchor positioning (Safari before 26, Firefox before 147).
 *
 * - The first value is the current position, then a new one follows whenever the anchor or the
 *   floating element is resized, anything scrolls or the window is resized.
 * - Positions are `left` / `top` values for `position: fixed` (e.g. a popover in the top layer),
 *   flipped like `position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline`
 *   (see {@link placeAnchored}).
 * - Only the latest position is kept while the loop body runs, so a slow loop never falls behind.
 * - Aborting `signal`, `break` and `return()` end it at once and remove the observers.
 *
 * ```ts
 * import { anchorPosition } from '@telperion/dom-utils/element/anchor-position';
 *
 * const below = { inline: { floating: 'center', anchor: 'center' }, block: { floating: 'start', anchor: 'end' } } as const;
 *
 * for await (const { x, y } of anchorPosition(menu, button, below, { signal })) {
 *   menu.style.left = `${x}px`;
 *   menu.style.top = `${y}px`;
 * }
 * ```
 *
 * @param floating The element to place; it must have `position: fixed` and be rendered to be measured
 * @param anchor The element to place it next to
 * @param placement Which point of the floating element meets which point of the anchor
 * @param options The signal that ends the iteration
 * @returns An async generator of positions
 */
export function anchorPosition(floating: HTMLElement, anchor: Element, placement: AnchorPlacement, { signal }: AnchorPositionOptions = {}): AsyncGenerator<AnchoredPosition, void, undefined> {
  return abortableGenerator(signal, ended => {
    const queue = new AbortableQueue<AnchoredPosition>({ signal: ended, latestOnly: true });
    const measure = () => queue.push(placeAnchored(layoutOf(floating, anchor), placement));
    const observer = new ResizeObserver(measure);

    // Disconnected at once when the iteration ends, even while the loop body runs
    ended.addEventListener('abort', () => observer.disconnect(), { once: true });
    observer.observe(floating);
    observer.observe(anchor);
    // Capture: a scroll in any scroll container moves the anchor
    window.addEventListener('scroll', measure, { capture: true, passive: true, signal: ended });
    window.addEventListener('resize', measure, { passive: true, signal: ended });
    measure();

    return queue;
  });
}

/**
 * Measures what {@link placeAnchored} needs from the page
 */
function layoutOf(floating: HTMLElement, anchor: Element): AnchorLayout {
  const style = getComputedStyle(floating);
  const root = document.documentElement;

  return {
    anchor: anchor.getBoundingClientRect(),
    // offset* sizes leave out transforms such as a centering translate
    floating: { width: floating.offsetWidth, height: floating.offsetHeight },
    margin: { top: parseFloat(style.marginTop) || 0, right: parseFloat(style.marginRight) || 0, bottom: parseFloat(style.marginBottom) || 0, left: parseFloat(style.marginLeft) || 0 },
    viewport: { width: root.clientWidth, height: root.clientHeight },
    rtl: style.direction === 'rtl',
  };
}
