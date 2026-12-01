import { bytesEqual } from './bytes-equal';

describe('Bytes Equal Function', () => {
  it('should be true for the same bytes', () => {
    expect(bytesEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
  });

  it('should be true for two empty arrays', () => {
    expect(bytesEqual(new Uint8Array(), new Uint8Array())).toBe(true);
  });

  it.each([
    [[1, 2, 3], [0, 2, 3]],
    [[1, 2, 3], [1, 0, 3]],
    [[1, 2, 3], [1, 2, 0]],
    [[0x80], [0x00]],
  ])('should be false for %j and %j', (a, b) => {
    expect(bytesEqual(new Uint8Array(a), new Uint8Array(b))).toBe(false);
  });

  it.each([
    [[1, 2], [1, 2, 3]],
    [[1, 2, 3], [1, 2]],
    [[], [0]],
  ])('should be false for %j and %j, whose lengths differ', (a, b) => {
    expect(bytesEqual(new Uint8Array(a), new Uint8Array(b))).toBe(false);
  });

  it('should compare only the bytes of offset views', () => {
    const a = new Uint8Array([9, 1, 2, 9]).subarray(1, 3);
    const b = new Uint8Array([1, 2]);

    expect(bytesEqual(a, b)).toBe(true);
  });

  it('should compare large arrays', () => {
    const a = Uint8Array.from({ length: 100_000 }, (_, index) => index % 256);
    const b = a.slice();

    expect(bytesEqual(a, b)).toBe(true);

    b[99_999] ^= 1;

    expect(bytesEqual(a, b)).toBe(false);
  });
});
