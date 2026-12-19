import { mixOklab } from './mix-oklab';

describe('mixOklab', () => {
  it('mixes as color-mix(in oklab, …) does', () => {
    expect(mixOklab('#1f5aa6', '#ffffff', 0.6)).toBe('#789bcc');
    expect(mixOklab('#111111', '#ffffff', 0.04)).toBe('#f4f4f4');
  });

  it('gives either colour at the ends', () => {
    expect(mixOklab('#1f5aa6', '#000', 1)).toBe('#1f5aa6');
    expect(mixOklab('#1f5aa6', '#000', 0)).toBe('#000000');
  });

  it('clamps the weight', () => {
    expect(mixOklab('#123456', '#fff', 2)).toBe('#123456');
    expect(mixOklab('#123456', '#fff', -1)).toBe('#ffffff');
  });

  it('keeps the mix in sRGB', () => {
    expect(mixOklab('#ff0000', '#0000ff', 0.5)).toMatch(/^#[0-9a-f]{6}$/);
    expect(mixOklab('#00ff00', '#ff00ff', 0.5)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('throws for what is not a hex colour', () => {
    expect(() => mixOklab('red', '#fff', 0.5)).toThrow(RangeError);
  });
});
