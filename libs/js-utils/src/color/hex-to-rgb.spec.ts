import { hexToRgb } from './hex-to-rgb';

describe('hexToRgb', () => {
  it('reads #rrggbb in any case', () => {
    expect(hexToRgb('#0f766e')).toEqual([15, 118, 110]);
    expect(hexToRgb('#0F766E')).toEqual([15, 118, 110]);
  });

  it('reads #rgb with each digit doubled', () => {
    expect(hexToRgb('#fff')).toEqual([255, 255, 255]);
    expect(hexToRgb('#0A8')).toEqual([0, 170, 136]);
  });

  it.each(['', 'fff', '#ff', '#ffff', '#fffffff', '#gggggg', 'red', 'rgb(0, 0, 0)', ' #ffffff'])('throws a RangeError for %j', color => {
    expect(() => hexToRgb(color)).toThrow(RangeError);
  });
});
