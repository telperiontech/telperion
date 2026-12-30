import { same } from './same';

describe('same', () => {
  it('takes everything that is not filled in as one value', () => {
    const empty = [null, undefined, '', false, [], {}, { street: '', city: null }];

    expect(empty.flatMap(a => empty.map(b => same(a, b)))).not.toContain(false);
    expect([0, 'a', true, ['a'], { city: 'Ankara' }].map(value => same(value, null))).not.toContain(true);
  });

  it('compares lists and objects by what they hold', () => {
    expect(same({ a: 1, b: ['x'] }, { b: ['x'], a: 1, c: '' })).toBe(true);
    expect(same(['a', 'b'], ['b', 'a'])).toBe(false);
    expect(same(['a'], ['a', ''])).toBe(false);
    expect(same(['a'], { 0: 'a' })).toBe(false);
  });

  it('tells dates and files apart', () => {
    const [one, other] = [new File(['1'], 'a.txt'), new File(['2'], 'a.txt')];

    expect(same(new Date(1), new Date(2))).toBe(false);
    expect(same(new Date(1), new Date(1).toJSON())).toBe(true);
    expect(same(one, other)).toBe(false);
    expect(same(one, one)).toBe(true);
  });
});
