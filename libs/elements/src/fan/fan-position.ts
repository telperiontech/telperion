/** A point or a distance in CSS pixels: `x` to the right, `y` down. */
export interface FanPoint {
  readonly x: number;
  readonly y: number;
}

/** A size in CSS pixels. */
export interface FanSize {
  readonly width: number;
  readonly height: number;
}

/** A box in viewport coordinates, as `getBoundingClientRect()` gives it. */
export interface FanBox extends FanPoint, FanSize {}

/** Distances from each edge of the strip, as for `clip-path: inset()`. */
export interface FanInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** Where an opening `<tp-fan>` puts its strip of options. */
export interface FanOpening {
  /** Where the strip sits (`position: fixed`), so that the selected option covers the anchor. */
  readonly origin: FanPoint;
  /** How far the open strip slides from its origin to fit in the viewport. */
  readonly shift: FanPoint;
  /** The insets that clip the strip down to the selected option. */
  readonly clip: FanInsets;
}

/** Where a closing `<tp-fan>` moves its strip: the selected option back onto the anchor. */
export interface FanClosing {
  /** How far the strip moves from its origin. */
  readonly translate: FanPoint;
  /** The insets that clip the strip down to the selected option. */
  readonly clip: FanInsets;
}

/**
 * The geometry of `<tp-fan>`: its options sit in a strip, and the selected one always covers the
 * anchor (the trigger). Opening, the strip slides as little as needed to fit in the viewport; closing,
 * it moves the newly selected option onto the anchor and clips itself down to it.
 *
 * Both axes go through the same steps, so it does not matter which one the options run along, nor the
 * writing mode or direction: the boxes are physical, as the browser measures them.
 */
export class FanPosition {
  /** Space kept between the open strip and the edges of the viewport, in CSS pixels. */
  static readonly MARGIN = 8;

  /**
   * Places an opening strip.
   *
   * @param anchor   The box the selected option covers.
   * @param strip    The strip, as measured now (with any translation it has).
   * @param selected The selected option, measured together with the strip.
   * @param viewport The size of the viewport.
   * @param margin   Space kept from the edges of the viewport.
   */
  static open(anchor: FanBox, strip: FanBox, selected: FanBox, viewport: FanSize, margin = FanPosition.MARGIN): FanOpening {
    const offset = FanPosition.#offset(strip, selected);
    const origin = { x: anchor.x - offset.x, y: anchor.y - offset.y };

    return {
      origin,
      shift: {
        x: FanPosition.#fit(origin.x, strip.width, viewport.width, margin),
        y: FanPosition.#fit(origin.y, strip.height, viewport.height, margin),
      },
      clip: FanPosition.#clip(strip, selected, offset),
    };
  }

  /**
   * Places a closing strip, whose origin was set when it opened.
   *
   * @param anchor   The box the selected option covers.
   * @param origin   The origin of the strip, from {@link open}.
   * @param strip    The strip, as measured now (with any translation it has).
   * @param selected The newly selected option, measured together with the strip.
   */
  static close(anchor: FanBox, origin: FanPoint, strip: FanBox, selected: FanBox): FanClosing {
    const offset = FanPosition.#offset(strip, selected);

    return {
      translate: { x: anchor.x - origin.x - offset.x, y: anchor.y - origin.y - offset.y },
      clip: FanPosition.#clip(strip, selected, offset),
    };
  }

  /** Where the selected option sits in the strip; a translation they share cancels out. */
  static #offset(strip: FanBox, selected: FanBox): FanPoint {
    return { x: selected.x - strip.x, y: selected.y - strip.y };
  }

  /**
   * How far a strip that starts at `start` and is `size` long moves to fit in `room` with `margin` on
   * both sides. One too long for the room starts at the margin.
   */
  static #fit(start: number, size: number, room: number, margin: number): number {
    const end = Math.max(room - margin - size, margin);

    return Math.min(Math.max(start, margin), end) - start;
  }

  /** The insets that clip the strip down to the selected option. */
  static #clip(strip: FanSize, selected: FanSize, offset: FanPoint): FanInsets {
    return {
      top: offset.y,
      right: strip.width - offset.x - selected.width,
      bottom: strip.height - offset.y - selected.height,
      left: offset.x,
    };
  }
}
