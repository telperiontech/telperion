import { isRank } from './is-rank';
import { ranksAfter } from './ranks-after';

describe('ranksAfter', () => {
  it('should create ascending ranks after a rank', () => {
    const ranks = ranksAfter('V', 3);

    expect(ranks).toHaveLength(3);
    expect([...ranks].sort()).toEqual(ranks);
    expect(ranks[0] > 'V').toBe(true);
    expect(ranks.every(isRank)).toBe(true);
  });

  it('should start an empty list', () => {
    expect(ranksAfter(null, 3)).toEqual(['V', 'l', 't']);
  });

  it('should grow by about one digit per five appended ranks', () => {
    const ranks = ranksAfter(null, 500);

    expect(new Set(ranks).size).toBe(500);
    expect([...ranks].sort()).toEqual(ranks);
    expect(ranks.at(-1)?.length).toBeLessThanOrEqual(101);
  });

  it.each([0, -1])('should create no ranks for count %d', (count) => {
    expect(ranksAfter('V', count)).toEqual([]);
  });

  it('should throw for a malformed rank', () => {
    expect(() => ranksAfter('V0', 1)).toThrow('Malformed rank');
  });
});
