import { ThemePalette } from './theme-palette';

describe('ThemePalette', () => {
  const palette = new ThemePalette({
    colors: { primary: '#1f5aa6', warning: '#f1c21b' },
    black: '#111',
    white: '#ffffff',
    schemes: { text: ['black', 'neutral-40'], background: ['neutral-40', 'neutral-910'], accent: ['primary', 'primary-300'] },
  });

  it('computes shades as the browser mixes them in OKLab', () => {
    expect(palette.color('primary')).toBe('#1f5aa6');
    expect(palette.color('primary-500')).toBe('#1f5aa6');
    expect(palette.color('primary-300')).toBe('#789bcc');
    expect(palette.color('primary-700')).toBe('#1d3c66');
  });

  it('runs the neutral scale from white to black', () => {
    expect(palette.color('neutral-40')).toBe('#f4f4f4');
    expect(palette.color('neutral')).toBe(palette.color('neutral-500'));
  });

  it('names the ends and contrast', () => {
    expect([palette.black, palette.white]).toEqual(['#111111', '#ffffff']);
    expect([palette.color('black'), palette.color('white'), palette.color('contrast')]).toEqual(['#111111', '#ffffff', '#111111']);
  });

  it('picks the readable text colour on each colour', () => {
    expect(palette.color('on-primary')).toBe('#ffffff');
    expect(palette.color('on-warning')).toBe('#111111');
    expect(palette.color('on-contrast')).toBe('#ffffff');
    expect(palette.color('on-primary-100')).toBe('#111111');
  });

  it('reads a semantic colour in light and in dark', () => {
    expect(palette.color('text')).toBe('#111111');
    expect(palette.color('text', 'dark')).toBe('#f4f4f4');
    expect(palette.color('accent', 'dark')).toBe('#789bcc');
  });

  it('lists the base colour names', () => {
    expect(palette.names).toEqual(['primary', 'warning']);
  });

  it('measures the contrast of two tokens', () => {
    expect(palette.contrast('black', 'white')).toBeCloseTo(18.88, 1);
  });

  it('lists the pairs that are not readable enough, in each scheme', () => {
    expect(palette.problems([{ text: 'text', background: 'background', minimum: 7 }])).toEqual([]);
    expect(palette.problems([{ text: 'warning', background: 'white' }], ['light'])).toEqual([
      { text: 'warning', background: 'white', minimum: 4.5, scheme: 'light', ratio: expect.any(Number) },
    ]);
  });

  it('defaults to pure black and white', () => {
    const plain = new ThemePalette({ colors: {} });

    expect([plain.black, plain.white]).toEqual(['#000000', '#ffffff']);
  });

  it('throws for a colour it does not have', () => {
    expect(() => palette.color('brand')).toThrow(RangeError);
  });
});
