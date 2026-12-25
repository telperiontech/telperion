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
    expect(palette.readable(palette.color('primary'))).toBe('#ffffff');
    expect(palette.readable(palette.color('warning'))).toBe('#111111');
    expect(palette.readable(palette.color('contrast'))).toBe('#ffffff');
    expect(palette.readable(palette.color('primary-100'))).toBe('#111111');
    expect(palette.contrast('auto', 'primary')).toBe(palette.contrast('white', 'primary'));
    expect(palette.contrast('auto', 'primary-100')).toBe(palette.contrast('black', 'primary-100'));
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

  describe('with dark: swap-ends', () => {
    const swapped = new ThemePalette({ colors: { primary: '#1f5aa6' }, black: '#1a1a1a', white: '#ffffff', dark: 'swap-ends' });

    it('swaps the ends in the dark scheme', () => {
      expect(swapped.ends('light')).toEqual({ black: '#1a1a1a', white: '#ffffff' });
      expect(swapped.ends('dark')).toEqual({ black: '#ffffff', white: '#1a1a1a' });
      expect([swapped.color('white', 'dark'), swapped.color('black', 'dark'), swapped.color('contrast', 'dark')]).toEqual(['#1a1a1a', '#ffffff', '#ffffff']);
    });

    it('mixes every shade from the swapped ends in the dark scheme', () => {
      expect(swapped.color('neutral-40', 'dark')).toBe(new ThemePalette({ colors: {}, black: '#1a1a1a' }).color('neutral-960'));
      expect(swapped.color('primary-300')).toBe('#789bcc');
      expect(swapped.color('primary-300', 'dark')).not.toBe('#789bcc');
      expect(swapped.color('primary-300', 'dark')).toBe(new ThemePalette({ colors: { primary: '#1f5aa6' }, black: '#ffffff', white: '#1a1a1a' }).color('primary-300'));
    });

    it('keeps the base colours, and picks the text on each colour as it is in the scheme', () => {
      expect(swapped.color('primary', 'dark')).toBe('#1f5aa6');
      expect(swapped.readable(swapped.color('primary', 'dark'))).toBe('#ffffff');
      expect(swapped.contrast('auto', 'contrast', 'dark')).toBe(swapped.contrast('white', 'contrast', 'dark'));
      expect(swapped.contrast('auto', 'primary-100', 'dark')).toBe(swapped.contrast('black', 'primary-100', 'dark'));
    });

    it('checks a pair with each scheme\'s own shades', () => {
      // Near the black end in light, near the white end (#1a1a1a) in dark: readable in both
      expect(swapped.problems([{ text: 'neutral-700', background: 'white' }])).toEqual([]);
      // The same grey in both schemes would fail one of them
      expect(new ThemePalette({ colors: {}, black: '#1a1a1a' }).problems([{ text: 'neutral-700', background: 'neutral-960' }], ['light'])).toEqual([
        { text: 'neutral-700', background: 'neutral-960', minimum: 4.5, scheme: 'light', ratio: expect.any(Number) },
      ]);
    });

    it('reads a semantic colour\'s dark token with the swapped ends', () => {
      const semantic = new ThemePalette({ colors: {}, dark: 'swap-ends', schemes: { surface: ['neutral-40', 'neutral-40'] } });

      expect(semantic.color('surface', 'dark')).toBe(semantic.color('neutral-960'));
    });

    it('leaves the ends alone without it', () => {
      expect(palette.ends('dark')).toEqual(palette.ends('light'));
      expect(palette.color('neutral-40', 'dark')).toBe('#f4f4f4');
    });
  });

  it('defaults to pure black and white', () => {
    const plain = new ThemePalette({ colors: {} });

    expect([plain.black, plain.white]).toEqual(['#000000', '#ffffff']);
  });

  it('throws for a colour it does not have', () => {
    expect(() => palette.color('brand')).toThrow(RangeError);
  });
});
