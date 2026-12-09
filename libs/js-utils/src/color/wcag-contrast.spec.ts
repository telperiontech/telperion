import { WCAG_CONTRAST } from './wcag-contrast';

describe('WCAG_CONTRAST', () => {
  it('holds the WCAG 2 thresholds', () => {
    expect(WCAG_CONTRAST).toEqual({ AA: 4.5, AALarge: 3, AAA: 7, AAALarge: 4.5, NonText: 3 });
  });

  it('is frozen', () => {
    expect(Object.isFrozen(WCAG_CONTRAST)).toBe(true);
  });
});
