
import './compact';

describe('Compact Proto Function', () => {
  it('should remove all falsy values', () => {
    const array = [0, '', undefined, NaN, null, false];
    const result = [...array, ...array].compact();
    expect(result.length).toBe(0);
  });

  it('should keep only truthy values', () => {
    const falsyValues = [0, '', undefined, NaN, null, false];
    const truthyValues = ['asd', 1, true, [], {}, Symbol()];
    const result = [...falsyValues, ...truthyValues].compact();
    expect(result).toEqual(truthyValues);
  });
});

describe('Compact Proto Function types', () => {
  it('drops the falsy members of the element type', () => {
    const present: string[] = ['a', null, undefined].compact();

    expect(present).toEqual(['a']);
  });
});
