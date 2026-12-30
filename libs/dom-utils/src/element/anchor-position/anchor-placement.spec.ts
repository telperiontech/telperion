import { describe, expect, it } from 'vitest';

import { placeAnchored } from './anchor-placement';
import type { AnchorLayout, AnchorPlacement } from './anchor-placement';

describe('placeAnchored', () => {
  /** A 100×40 anchor at (200, 300) in a 1000×800 viewport, a 60×20 floating element without margins */
  const layout = (overrides: Partial<AnchorLayout> = {}): AnchorLayout => ({
    anchor: { left: 200, top: 300, width: 100, height: 40 },
    floating: { width: 60, height: 20 },
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    viewport: { width: 1000, height: 800 },
    ...overrides,
  });
  const centeredAbove: AnchorPlacement = { inline: { floating: 'center', anchor: 'center' }, block: { floating: 'end', anchor: 'start' } };
  const startBelow: AnchorPlacement = { inline: { floating: 'start', anchor: 'start' }, block: { floating: 'start', anchor: 'end' } };

  it('puts the floating point on the anchor point', () => {
    expect(placeAnchored(layout(), centeredAbove)).toEqual({ x: 220, y: 280, placement: centeredAbove });
    expect(placeAnchored(layout(), startBelow)).toEqual({ x: 200, y: 340, placement: startBelow });
  });

  it('centers on the middle of the anchor', () => {
    const middle: AnchorPlacement = { inline: { floating: 'end', anchor: 'start' }, block: { floating: 'center', anchor: 'center' } };

    expect(placeAnchored(layout(), middle)).toMatchObject({ x: 140, y: 310 });
  });

  it('pushes away from the anchor by the margin on the facing edge', () => {
    const margin = { top: 8, right: 0, bottom: 4, left: 0 };

    // Below: the top margin is the gap; y is the margin box, so the border box lands 8px lower
    expect(placeAnchored(layout({ margin }), startBelow).y).toBe(340);
    // Above: the bottom margin is the gap; the border box ends 4px above the anchor
    expect(placeAnchored(layout({ margin }), centeredAbove).y).toBe(300 - 4 - 20 - 8);
  });

  it('flips the block axis when there is no room', () => {
    const { y, placement } = placeAnchored(layout({ anchor: { left: 200, top: 5, width: 100, height: 40 } }), centeredAbove);

    expect(y).toBe(45);
    expect(placement.block).toEqual({ floating: 'start', anchor: 'end' });
  });

  it('flips the inline axis when only that fits', () => {
    const endToEnd: AnchorPlacement = { inline: { floating: 'start', anchor: 'end' }, block: { floating: 'center', anchor: 'center' } };
    const { x, placement } = placeAnchored(layout({ anchor: { left: 900, top: 300, width: 80, height: 40 } }), endToEnd);

    expect(x).toBe(840);
    expect(placement.inline).toEqual({ floating: 'end', anchor: 'start' });
  });

  it('keeps the given placement when nothing fits', () => {
    const huge = layout({ floating: { width: 2000, height: 2000 } });

    expect(placeAnchored(huge, startBelow).placement).toBe(startBelow);
  });

  it('mirrors the inline axis right to left', () => {
    // Start is the right edge: the floating right edge on the anchor right edge (300)
    expect(placeAnchored(layout({ rtl: true }), startBelow).x).toBe(240);
  });

  describe('with shift', () => {
    const wide = { floating: { width: 220, height: 20 }, viewport: { width: 375, height: 800 } };
    const beside: AnchorPlacement = { inline: { floating: 'start', anchor: 'end' }, block: { floating: 'start', anchor: 'start' } };

    it('places as without it where there is room', () => {
      expect(placeAnchored(layout(), startBelow, { shift: true })).toEqual(placeAnchored(layout(), startBelow));
    });

    it('flips each axis on its own', () => {
      const corner = { anchor: { left: 960, top: 770, width: 20, height: 20 } };

      expect(placeAnchored(layout(corner), startBelow, { shift: true })).toMatchObject({ x: 920, y: 750 });
    });

    it('moves in from the edge where neither side has room, on the side with more', () => {
      expect(placeAnchored(layout({ ...wide, anchor: { left: 12, top: 100, width: 170, height: 40 } }), beside, { shift: true }).x).toBe(375 - 220);
      expect(placeAnchored(layout({ ...wide, anchor: { left: 193, top: 100, width: 170, height: 40 } }), beside, { shift: true }).x).toBe(0);
    });

    it('starts at the start of the viewport when it is larger than it', () => {
      const margin = { top: 4, right: 0, bottom: 4, left: 0 };

      expect(placeAnchored(layout({ margin, floating: { width: 60, height: 900 } }), startBelow, { shift: true }).y).toBe(0);
    });

    it('mirrors the inline axis in rtl', () => {
      expect(placeAnchored(layout({ ...wide, rtl: true, anchor: { left: 193, top: 100, width: 170, height: 40 } }), beside, { shift: true }).x).toBe(0);
    });
  });
});
