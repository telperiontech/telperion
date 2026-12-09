import { relativeLuminance } from './relative-luminance';

describe('relativeLuminance', () => {
  it('is 0 for black and 1 for white', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#fff')).toBeCloseTo(1, 10);
  });

  it('weights the channels as sRGB does', () => {
    expect(relativeLuminance('#ff0000')).toBeCloseTo(0.2126, 10);
    expect(relativeLuminance('#00ff00')).toBeCloseTo(0.7152, 10);
    expect(relativeLuminance('#0000ff')).toBeCloseTo(0.0722, 10);
  });

  it('linearizes the channels', () => {
    expect(relativeLuminance('#0f766e')).toBeCloseTo(0.1418, 4);
    expect(relativeLuminance('#808080')).toBeCloseTo(0.2159, 4);
  });
});
