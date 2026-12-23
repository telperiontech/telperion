import { fromOklab, toOklab, toOklch } from './oklab';

describe('toOklab', () => {
  it('puts white at lightness 1 and black at 0, both without chroma', () => {
    expect(toOklab('#ffffff').map(value => +value.toFixed(4))).toEqual([1, 0, 0]);
    expect(toOklab('#000').map(value => +value.toFixed(4))).toEqual([0, 0, 0]);
  });

  it('round-trips through fromOklab', () => {
    ['#257de0', '#d9581c', '#00866c', '#123456'].forEach(color => expect(fromOklab(toOklab(color))).toBe(color));
  });
});

describe('toOklch', () => {
  it('gives grey no chroma', () => {
    expect(toOklch('#808080')[1]).toBeLessThan(1e-6);
  });

  it('gives lightness, chroma and a hue in degrees', () => {
    const [lightness, chroma, hue] = toOklch('#257de0');

    expect(lightness).toBeCloseTo(0.592, 2);
    expect(chroma).toBeGreaterThan(0.15);
    expect(hue).toBeGreaterThan(250);
    expect(hue).toBeLessThan(270);
  });
});
