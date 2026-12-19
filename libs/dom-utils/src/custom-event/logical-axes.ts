/** One of the two logical axes: `block` runs across lines (down in horizontal text), `inline` along them */
export type LogicalAxis = 'block' | 'inline';

/** One end of a logical axis */
export type LogicalEdge = 'start' | 'end';

/** A distance along each logical axis of an element: positive from start toward end */
export interface Logical {
  readonly block: number;
  readonly inline: number;
}

/**
 * Maps physical distances (x to the right, y down) onto the logical axes of an element, by its `writing-mode`
 * and `direction`: in `vertical-rl` the block axis runs right to left, in `rtl` the inline axis runs right to
 * left, and so on.
 *
 * Scroll positions map the same way, as CSSOM View puts the scroll origin at the start: `scrollLeft` of a
 * `rtl` element goes from 0 down as it scrolls toward the inline end, so its inline position is `-scrollLeft`.
 */
export class LogicalAxes {
  /** The two logical axes */
  static readonly AXES: readonly LogicalAxis[] = Object.freeze(['block', 'inline'] as const);

  /** The two ends of an axis */
  static readonly EDGES: readonly LogicalEdge[] = Object.freeze(['start', 'end'] as const);

  /** The sign of a movement toward each end */
  static readonly SIGNS: Readonly<Record<LogicalEdge, number>> = Object.freeze({ start: -1, end: 1 });

  /** Per writing mode, for `ltr`: block from x, block from y, inline from x, inline from y */
  static readonly #MODES: Readonly<Record<string, readonly [number, number, number, number]>> = {
    'horizontal-tb': [0, 1, 1, 0],
    'vertical-rl': [-1, 0, 0, 1],
    'vertical-lr': [1, 0, 0, 1],
    'sideways-rl': [-1, 0, 0, 1],
    'sideways-lr': [1, 0, 0, -1],
  };

  /** A physical movement (`x` right, `y` down) along the logical axes of `element`: positive toward the end */
  static of(element: Element, x: number, y: number): Logical {
    const [bx, by, ix, iy, inlineSign] = LogicalAxes.#mode(element);

    // `+ 0` turns a -0 into 0
    return { block: bx * x + by * y + 0, inline: inlineSign * (ix * x + iy * y) + 0 };
  }

  /** A physical size (`width`, `height`) along the logical axes of `element` */
  static size(element: Element, width: number, height: number): Logical {
    const [bx, by, ix, iy] = LogicalAxes.#mode(element).map(Math.abs);

    return { block: (bx ?? 0) * width + (by ?? 0) * height, inline: (ix ?? 0) * width + (iy ?? 0) * height };
  }

  /** The end a signed movement goes toward */
  static edgeOf(sign: number): LogicalEdge {
    return sign < 0 ? 'start' : 'end';
  }

  /** The mapping of the element's writing mode, and the sign of its inline direction */
  static #mode(element: Element): readonly [number, number, number, number, number] {
    const { writingMode, direction } = getComputedStyle(element);
    const mode = LogicalAxes.#MODES[writingMode] ?? LogicalAxes.#MODES['horizontal-tb'] ?? [0, 1, 1, 0];

    return [...mode, direction === 'rtl' ? -1 : 1];
  }
}
