import { formatValues, parseValues } from './values';

describe('parseValues', () => {
  it('reads numbers separated by spaces or commas', () => {
    expect(parseValues('420000 310000')).toEqual([420000, 310000]);
    expect(parseValues('1, 2,3')).toEqual([1, 2, 3]);
  });

  it('reads gaps', () => {
    expect(parseValues('1 - 3')).toEqual([1, null, 3]);
    expect(parseValues('1,,3')).toEqual([1, null, 3]);
    expect(parseValues('1 x 3')).toEqual([1, null, 3]);
  });

  it('reads nothing as no values', () => {
    expect(parseValues(null)).toEqual([]);
    expect(parseValues('  ')).toEqual([]);
  });

  it('writes the attribute back', () => {
    expect(formatValues([1, null, 3])).toBe('1 - 3');
    expect(parseValues(formatValues([1, null, -2.5]))).toEqual([1, null, -2.5]);
  });
});
