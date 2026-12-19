import { hexToRgb } from './hex-to-rgb';
import { rgbToHex } from './rgb-to-hex';

describe('rgbToHex', () => {
  it('writes the channels as lowercase #rrggbb', () => {
    expect(rgbToHex([15, 118, 110])).toBe('#0f766e');
    expect(rgbToHex([0, 0, 0])).toBe('#000000');
  });

  it('rounds and clamps the channels', () => {
    expect(rgbToHex([255.4, -3, 127.5])).toBe('#ff0080');
  });

  it('reverses hexToRgb', () => {
    expect(rgbToHex(hexToRgb('#0F766E'))).toBe('#0f766e');
  });
});
