/**
 * Where an edge lies on one axis: the start edge, the middle or the end edge
 * (left / center / right inline in a left-to-right page, top / middle / bottom on the block axis)
 */
export type AnchorSide = 'start' | 'center' | 'end';

/**
 * Which point of the floating element meets which point of the anchor on one axis
 */
export interface AnchorAxisPlacement {
  /** The point of the floating element */
  floating: AnchorSide;
  /** The point of the anchor it is placed on */
  anchor: AnchorSide;
}

/**
 * How a floating element is placed next to its anchor, per axis
 *
 * ```ts
 * // Centered below the anchor: the floating top edge on the anchor bottom edge
 * const below: AnchorPlacement = {
 *   inline: { floating: 'center', anchor: 'center' },
 *   block: { floating: 'start', anchor: 'end' },
 * };
 * ```
 */
export interface AnchorPlacement {
  inline: AnchorAxisPlacement;
  block: AnchorAxisPlacement;
}

/**
 * The position of a floating element, as `left` / `top` in CSS pixels for `position: fixed`
 */
export interface AnchoredPosition {
  /** The `left` value: the margin box's left edge, so the element's own margins still apply */
  x: number;
  /** The `top` value: the margin box's top edge */
  y: number;
  /** The placement used, after flipping */
  placement: AnchorPlacement;
}

/**
 * What {@link placeAnchored} measures from the page
 */
export interface AnchorLayout {
  /** The anchor's border box in the viewport */
  anchor: Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>;
  /** The floating element's border-box size */
  floating: { width: number; height: number };
  /** The floating element's margins */
  margin: { top: number; right: number; bottom: number; left: number };
  /** The viewport size */
  viewport: { width: number; height: number };
  /** Whether the inline axis runs right to left */
  rtl?: boolean;
}

/** One axis of the layout, in the axis' own direction */
interface Axis {
  anchorStart: number;
  anchorSize: number;
  size: number;
  marginStart: number;
  marginEnd: number;
  viewport: number;
}

const OPPOSITE: Record<AnchorSide, AnchorSide> = { start: 'end', center: 'center', end: 'start' };
const OFFSET: Record<AnchorSide, number> = { start: 0, center: 0.5, end: 1 };

/** The same placement seen from the other side of the axis, as CSS `flip-block` / `flip-inline` makes it */
function flip({ floating, anchor }: AnchorAxisPlacement): AnchorAxisPlacement {
  return { floating: OPPOSITE[floating], anchor: OPPOSITE[anchor] };
}

/** Where the border box starts on an axis; margins push away from the edge they are on, as with CSS insets */
function start(axis: Axis, { floating, anchor }: AnchorAxisPlacement): number {
  const point = axis.anchorStart + axis.anchorSize * OFFSET[anchor];

  return {
    start: point + axis.marginStart,
    center: point - axis.size / 2 + (axis.marginStart - axis.marginEnd) / 2,
    end: point - axis.marginEnd - axis.size,
  }[floating];
}

/** Whether the margin box stays inside the viewport on an axis */
function fits(axis: Axis, borderStart: number): boolean {
  return borderStart - axis.marginStart >= 0 && borderStart + axis.size + axis.marginEnd <= axis.viewport;
}

/**
 * Places a floating element next to its anchor, the way CSS anchor positioning with
 * `position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline` does: the placement as
 * given if it fits in the viewport, otherwise the first flipped one that fits, otherwise the one given.
 *
 * Pure: it measures nothing, so it also runs outside a browser. {@link anchorPosition} measures
 * the page and follows it.
 *
 * Covers horizontal writing modes; `rtl` mirrors the inline axis.
 *
 * @param layout The measured anchor, floating element and viewport
 * @param placement The wanted placement
 * @returns The `left` / `top` values for `position: fixed` and the placement used
 */
export function placeAnchored(layout: AnchorLayout, placement: AnchorPlacement): AnchoredPosition {
  const { anchor, floating, margin, viewport, rtl = false } = layout;
  const inline: Axis = rtl
    ? { anchorStart: viewport.width - anchor.left - anchor.width, anchorSize: anchor.width, size: floating.width, marginStart: margin.right, marginEnd: margin.left, viewport: viewport.width }
    : { anchorStart: anchor.left, anchorSize: anchor.width, size: floating.width, marginStart: margin.left, marginEnd: margin.right, viewport: viewport.width };
  const block: Axis = { anchorStart: anchor.top, anchorSize: anchor.height, size: floating.height, marginStart: margin.top, marginEnd: margin.bottom, viewport: viewport.height };
  const tries: AnchorPlacement[] = [
    placement,
    { inline: placement.inline, block: flip(placement.block) },
    { inline: flip(placement.inline), block: placement.block },
    { inline: flip(placement.inline), block: flip(placement.block) },
  ];
  const fitting = tries.find(tried => fits(inline, start(inline, tried.inline)) && fits(block, start(block, tried.block)));
  const used = fitting ?? placement;
  const inlineStart = start(inline, used.inline);
  const left = rtl ? viewport.width - inlineStart - floating.width : inlineStart;

  return { x: left - margin.left, y: start(block, used.block) - margin.top, placement: used };
}
