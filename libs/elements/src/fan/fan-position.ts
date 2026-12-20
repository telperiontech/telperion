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

/**
 * The corner of the trigger that stays put when it changes size: its start on both logical axes, e.g.
 * the top left in left-to-right text, the top right in right-to-left text.
 */
export interface FanCorner {
  readonly x: "left" | "right";
  readonly y: "top" | "bottom";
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
 * The option and the anchor meet at the {@link FanCorner} that stays put when the trigger takes the
 * size of another option, so a picked option lands where the resized trigger will be.
 *
 * Both axes go through the same steps, so it does not matter which one the options run along: the
 * boxes are physical, as the browser measures them, and the writing mode and direction only pick the
 * corner.
 */
export class FanPosition {
  /** Space kept between the open strip and the edges of the viewport, in CSS pixels. */
  static readonly MARGIN = 8;

  /** The top left corner, the start of both axes in horizontal left-to-right text. */
  static readonly TOP_LEFT: FanCorner = Object.freeze({ x: "left", y: "top" });

  /**
   * Places an opening strip.
   *
   * @param anchor   The box the selected option covers.
   * @param strip    The strip, as measured now (with any translation it has).
   * @param selected The selected option, measured together with the strip.
   * @param viewport The size of the viewport.
   * @param corner   The corner where the option meets the anchor.
   * @param margin   Space kept from the edges of the viewport.
   */
  static open(anchor: FanBox, strip: FanBox, selected: FanBox, viewport: FanSize, corner = FanPosition.TOP_LEFT, margin = FanPosition.MARGIN): FanOpening {
    const move = FanPosition.#move(anchor, selected, corner);
    const origin = { x: strip.x + move.x, y: strip.y + move.y };

    return {
      origin,
      shift: {
        x: FanPosition.#fit(origin.x, strip.width, viewport.width, margin),
        y: FanPosition.#fit(origin.y, strip.height, viewport.height, margin),
      },
      clip: FanPosition.#clip(strip, selected),
    };
  }

  /**
   * Places a closing strip, whose origin was set when it opened.
   *
   * @param anchor   The box the selected option covers.
   * @param origin   The origin of the strip, from {@link open}.
   * @param strip    The strip, as measured now (with any translation it has).
   * @param selected The newly selected option, measured together with the strip.
   * @param corner   The corner where the option meets the anchor.
   */
  static close(anchor: FanBox, origin: FanPoint, strip: FanBox, selected: FanBox, corner = FanPosition.TOP_LEFT): FanClosing {
    const move = FanPosition.#move(anchor, selected, corner);

    return {
      translate: { x: strip.x + move.x - origin.x, y: strip.y + move.y - origin.y },
      clip: FanPosition.#clip(strip, selected),
    };
  }

  /** How far the selected option moves to meet the anchor at `corner`. */
  static #move(anchor: FanBox, selected: FanBox, corner: FanCorner): FanPoint {
    const at = (box: FanBox): FanPoint => ({
      x: corner.x === "left" ? box.x : box.x + box.width,
      y: corner.y === "top" ? box.y : box.y + box.height,
    });
    const [to, from] = [at(anchor), at(selected)];

    return { x: to.x - from.x, y: to.y - from.y };
  }

  /**
   * How far a strip that starts at `start` and is `size` long moves to fit in `room` with `margin` on
   * both sides. One too long for the room starts at the margin.
   */
  static #fit(start: number, size: number, room: number, margin: number): number {
    const end = Math.max(room - margin - size, margin);

    return Math.min(Math.max(start, margin), end) - start;
  }

  /** The insets that clip the strip down to the selected option; a translation they share cancels out. */
  static #clip(strip: FanBox, selected: FanBox): FanInsets {
    return {
      top: selected.y - strip.y,
      right: strip.x + strip.width - selected.x - selected.width,
      bottom: strip.y + strip.height - selected.y - selected.height,
      left: selected.x - strip.x,
    };
  }
}
