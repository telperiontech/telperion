import { chunk } from './chunk';

describe('Chunk Function', () => {
  it.each([
    [[1, 2, 3, 4, 5], 2, [[1, 2], [3, 4], [5]]],
    [[1, 2, 3, 4], 2, [[1, 2], [3, 4]]],
    [[1, 2], 5, [[1, 2]]],
    [[1, 2], 1, [[1], [2]]],
    [[], 2, []],
  ])('should split %j by %j into %j', (array, size, expected) => {
    expect(chunk(array, size)).toEqual(expected);
  });

  it('should leave the given array as it is', () => {
    const array: readonly number[] = Object.freeze([1, 2, 3]);
    const [first] = chunk(array, 3);

    first.push(4);

    expect(array).toEqual([1, 2, 3]);
  });

  it.each([0, -1, 1.5, NaN, Infinity])('should refuse the size %j', size => {
    expect(() => chunk([1, 2], size)).toThrow(RangeError);
    expect(() => chunk([], size)).toThrow(RangeError);
  });
});
