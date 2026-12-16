import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';

import { KeyRange } from './key-range';

describe('KeyRange', () => {
  it('covers every array key with a prefix, and nothing else', () => {
    const range = KeyRange.prefix(['v1']);

    expect(range.includes(['v1', 0])).toBe(true);
    expect(range.includes(['v1', 'meta'])).toBe(true);
    expect(range.includes(['v1'])).toBe(true);
    expect(range.includes(['v10', 0])).toBe(false);
    expect(range.includes(['v0', 9])).toBe(false);
  });

  it('turns keys and ranges into plain bounds and back', () => {
    expect(KeyRange.bounds(5)).toEqual({ lower: 5, upper: 5, lowerOpen: false, upperOpen: false });
    expect(KeyRange.bounds(undefined)).toEqual({ lower: undefined, upper: undefined, lowerOpen: false, upperOpen: false });
    expect(KeyRange.bounds(IDBKeyRange.lowerBound(3, true))).toEqual({ lower: 3, upper: undefined, lowerOpen: true, upperOpen: true });

    expect(KeyRange.fromBounds(KeyRange.bounds(undefined))).toBeNull();
    expect(KeyRange.fromBounds({ upper: 4, upperOpen: true, lowerOpen: false })!.includes(4)).toBe(false);
    expect(KeyRange.fromBounds({ lower: 1, upper: 2, lowerOpen: false, upperOpen: false })!.includes(2)).toBe(true);
  });

  it('tells ranges from keys', () => {
    expect(KeyRange.isRange(IDBKeyRange.only(1))).toBe(true);
    expect(KeyRange.isRange([1, 2])).toBe(false);
    expect(KeyRange.isRange(new Date())).toBe(false);
    expect(KeyRange.isRange(undefined)).toBe(false);
  });
});
