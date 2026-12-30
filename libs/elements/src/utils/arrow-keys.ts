import { type LogicalAxis, LogicalAxes } from "@telperion/dom-utils/event/logical-axes";

/** The physical direction of each arrow key: `x` to the right, `y` down. */
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
};

/**
 * Where an arrow `key` points on the logical `axis` of `element`, as its writing mode and direction turn
 * it: `-1` toward the start, `1` toward the end, `0` across the axis or for no arrow.
 */
export function arrowAlong(key: string, axis: LogicalAxis, element: Element): number {
  const [x, y] = ARROWS[key] ?? [0, 0];

  return Math.sign(LogicalAxes.of(element, x, y)[axis]);
}
