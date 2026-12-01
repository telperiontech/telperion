import { compareBytes } from './compare-bytes';

const compare = (a: number[], b: number[]) => Math.sign(compareBytes(new Uint8Array(a), new Uint8Array(b)));

describe('Compare Bytes Function', () => {
  it.each([
    [[1, 2], [1, 3], -1],
    [[1, 3], [1, 2], 1],
    [[2], [1, 255], 1],
    [[1], [1, 0], -1],
    [[1, 0], [1], 1],
    [[], [0], -1],
    [[1, 2, 3], [1, 2, 3], 0],
    [[], [], 0],
    [[255], [0], 1],
  ])('should order %j against %j as %j', (a, b, expected) => {
    expect(compare(a, b)).toBe(expected);
  });

  it('should sort byte arrays lexicographically', () => {
    const sorted = [[2], [1, 2], [], [1], [1, 1, 9], [0, 255]]
      .map((bytes) => new Uint8Array(bytes))
      .sort(compareBytes)
      .map((bytes) => Array.from(bytes));

    expect(sorted).toEqual([[], [0, 255], [1], [1, 1, 9], [1, 2], [2]]);
  });

  it('should compare only the bytes of offset views', () => {
    const a = new Uint8Array([0, 5, 6, 0]).subarray(1, 3);

    expect(compareBytes(a, new Uint8Array([5, 6]))).toBe(0);
  });
});
