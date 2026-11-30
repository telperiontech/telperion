import { isRank } from './is-rank';
import { rankBetween } from './rank-between';

describe('rankBetween', () => {
  it.each<[string | null, string | null]>([
    [null, null],
    [null, 'V'],
    ['V', null],
    ['V', 'W'],
    ['V', 'V1'],
    ['a', 'a01'],
    ['zzz', null],
    [null, '01'],
    [null, '1'],
    ['0V', '1'],
    ['W', 'W1'],
    ['9', 'A'],
    ['Z', 'a'],
  ])('should fit a rank between %j and %j', (a, b) => {
    const rank = rankBetween(a, b);

    expect(isRank(rank)).toBe(true);
    expect(a === null || a < rank).toBe(true);
    expect(b === null || rank < b).toBe(true);
  });

  it('should create the documented ranks', () => {
    expect(rankBetween(null, null)).toBe('V');
    expect(rankBetween('V', null)).toBe('l');
    expect(rankBetween(null, 'V')).toBe('G');
    expect(rankBetween('V', 'W')).toBe('VV');
  });

  it('should keep fitting ranks into the same gap', () => {
    const ranks = Array.from({ length: 200 }).reduce<string[]>((list) => [...list, rankBetween(list.at(-1) ?? 'A', 'B')], []);

    expect(ranks.every((rank, index) => 'A' < rank && rank < 'B' && (index === 0 || ranks[index - 1] < rank))).toBe(true);
    expect(Math.max(...ranks.map((rank) => rank.length))).toBeLessThan(60);
  });

  it('should keep fitting ranks before the first one', () => {
    const ranks = Array.from({ length: 200 }).reduce<string[]>((list) => [rankBetween(null, list[0] ?? null), ...list], []);

    expect([...ranks].sort()).toEqual(ranks);
    expect(ranks.every(isRank)).toBe(true);
  });

  it('should order with plain comparison, not localeCompare', () => {
    const ranks = [rankBetween('Z', 'a'), 'Z', 'a', '9', 'A'];

    expect([...ranks].sort()).toEqual(['9', 'A', 'Z', ranks[0], 'a']);
  });

  it('should throw for reversed or equal bounds', () => {
    expect(() => rankBetween('W', 'V')).toThrow('is not below');
    expect(() => rankBetween('V', 'V')).toThrow('is not below');
  });

  it.each<[string | null, string | null]>([
    ['V0', null],
    ['V-', null],
    [null, ''],
    [null, 'ü'],
    ['', 'V'],
  ])('should throw for malformed ranks %j and %j', (a, b) => {
    expect(() => rankBetween(a, b)).toThrow('Malformed rank');
  });
});
