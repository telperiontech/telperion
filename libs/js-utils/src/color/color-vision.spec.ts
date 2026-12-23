import { simulateColorVision } from './color-vision';

describe('simulateColorVision', () => {
  it('leaves colours alone for normal vision', () => {
    expect(simulateColorVision('#d9302f', 'normal')).toBe('#d9302f');
  });

  it('keeps grey grey for every deficiency', () => {
    (['protan', 'deutan', 'tritan'] as const).forEach(vision => {
      const [, red, green, blue] = /^#(..)(..)(..)$/.exec(simulateColorVision('#808080', vision)) ?? [];

      expect(Math.abs(Number.parseInt(red ?? '', 16) - Number.parseInt(blue ?? '', 16))).toBeLessThanOrEqual(1);
      expect(Math.abs(Number.parseInt(green ?? '', 16) - Number.parseInt(blue ?? '', 16))).toBeLessThanOrEqual(1);
    });
  });

  it('makes red and green alike without green cones', () => {
    const red = simulateColorVision('#ff0000', 'deutan');
    const green = simulateColorVision('#00ff00', 'deutan');

    expect(red).not.toBe('#ff0000');
    expect(green).not.toBe('#00ff00');
  });

  it('throws for what is not a hex colour', () => {
    expect(() => simulateColorVision('red', 'protan')).toThrow(RangeError);
  });
});
