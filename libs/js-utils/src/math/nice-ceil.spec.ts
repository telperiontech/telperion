import { niceCeil } from './nice-ceil';

describe('NiceCeil Function', () => {
  it.each([
    [1, 1],
    [1.5, 2],
    [3, 5],
    [5, 5],
    [7, 10],
    [10, 10],
    [12, 20],
    [100, 100],
    [101, 200],
    [499, 500],
    [999.9, 1000],
    [1000, 1000],
    [6000, 10000],
    [123456789, 200000000],
  ])('should round %p up to %p', (value, expected) => {
    expect(niceCeil(value)).toBe(expected);
  });

  it.each([
    [0.3, 0.5],
    [0.03, 0.05],
    [0.1, 0.1],
    [0.15, 0.2],
    [0.0007, 0.001],
  ])('should round the fraction %p up to %p', (value, expected) => {
    expect(niceCeil(value)).toBe(expected);
  });

  it('should round exact powers of ten to themselves', () => {
    [1e-6, 1e-3, 1e-1, 1, 1e1, 1e3, 1e6, 1e15].forEach(value => expect(niceCeil(value)).toBe(value));
  });

  it('should use the given steps', () => {
    expect(niceCeil(30, [1, 2.5, 5])).toBe(50);
    expect(niceCeil(20, [1, 2.5, 5])).toBe(25);
    expect(niceCeil(7, [2, 5])).toBe(20);
    expect(niceCeil(1, [2, 5])).toBe(2);
    expect(niceCeil(0.3, [1, 3])).toBe(0.3);
    expect(niceCeil(4, [1])).toBe(10);
  });

  it('should return 0 for 0 and Infinity for Infinity', () => {
    expect(niceCeil(0)).toBe(0);
    expect(niceCeil(Infinity)).toBe(Infinity);
  });

  it('should return NaN for negative numbers and NaN', () => {
    expect(niceCeil(-3)).toBeNaN();
    expect(niceCeil(-Infinity)).toBeNaN();
    expect(niceCeil(NaN)).toBeNaN();
  });
});
