import { contrastRatio } from './contrast-ratio';
import { WCAG_CONTRAST } from './wcag-contrast';

describe('contrastRatio', () => {
  it('is 21 for black and white and 1 for a colour and itself', () => {
    expect(contrastRatio('#000', '#fff')).toBeCloseTo(21, 10);
    expect(contrastRatio('#0f766e', '#0F766E')).toBe(1);
  });

  it('does not depend on the order of the colours', () => {
    expect(contrastRatio('#0f766e', '#ffffff')).toBe(contrastRatio('#ffffff', '#0f766e'));
  });

  it('matches known ratios', () => {
    expect(contrastRatio('#0f766e', '#ffffff')).toBeCloseTo(5.47, 2);
    expect(contrastRatio('#ff0000', '#ffffff')).toBeCloseTo(4, 2);
    expect(contrastRatio('#0000ff', '#ffffff')).toBeCloseTo(8.59, 2);
  });

  it('puts the greys around the AA threshold on either side of it', () => {
    expect(contrastRatio('#767676', '#fff')).toBeGreaterThanOrEqual(WCAG_CONTRAST.AA);
    expect(contrastRatio('#777777', '#fff')).toBeLessThan(WCAG_CONTRAST.AA);
  });

  it('throws a RangeError for a colour that is not hex', () => {
    expect(() => contrastRatio('red', '#fff')).toThrow(RangeError);
  });
});
