import { isRank } from './is-rank';

describe('isRank', () => {
  it.each(['V', '1', 'z', 'a0V', '000z', 'Zz9'])('should accept %j', (value) => {
    expect(isRank(value)).toBe(true);
  });

  it.each(['', '0', 'V0', 'V-', 'a b', 'ü', 'V\n'])('should reject %j', (value) => {
    expect(isRank(value)).toBe(false);
  });
});
