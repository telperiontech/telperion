import { cond } from './cond';

describe('cond', () => {
  it('gives the then of the first pair whose when is truthy', () => {
    expect(cond([false, 'a'], [true, 'b'], [true, 'c'])).toBe('b');
    expect(cond([0, 'a'], ['', 'b'], [1, 'c'])).toBe('c');
    expect(cond([() => false, 'a'], [() => 'yes', 'b'])).toBe('b');
  });

  it('gives undefined when no pair matches', () => {
    expect(cond([false, 'a'], [() => null, 'b'])).toBeUndefined();
    expect(cond()).toBeUndefined();
  });

  it('gives falsy results as they are', () => {
    expect(cond([true, false], [true, 'later'])).toBe(false);
    expect(cond([true, null], [true, 'later'])).toBeNull();
    expect(cond([true, 0], [true, 'later'])).toBe(0);
    expect(cond([true, () => ''], [true, 'later'])).toBe('');
  });

  it('calls a then function and gives its result', () => {
    expect(cond([true, () => 'called'])).toBe('called');
  });

  it('gives a function result through a thunk', () => {
    const fn = (x: number) => x * 2;
    const result = cond([true, () => fn]);

    expect(result).toBe(fn);
  });

  it('runs functions only up to the first match', () => {
    const calls: string[] = [];
    const track = <T>(name: string, value: T) => () => (calls.push(name), value);
    const result = cond(
      [track('when 1', false), track('then 1', 'a')],
      [track('when 2', true), track('then 2', 'b')],
      [track('when 3', true), track('then 3', 'c')],
    );

    expect(result).toBe('b');
    expect(calls).toEqual(['when 1', 'when 2', 'then 2']);
  });

  it('lets a later pair rely on what earlier pairs ruled out', () => {
    const describe = (user: { name: string } | null) =>
      cond([user === null, 'nobody'], [() => user!.name.length > 3, () => `long: ${user!.name}`], [true, () => user!.name]);

    expect(describe(null)).toBe('nobody');
    expect(describe({ name: 'Galadriel' })).toBe('long: Galadriel');
    expect(describe({ name: 'Sam' })).toBe('Sam');
  });

  describe('types', () => {
    const flag = Math.random() > 2;

    it('unions every then, unwrapping functions, and adds undefined', () => {
      const result = cond([flag, 'a'], [() => flag, () => 1]);
      const typed: string | number | undefined = result;
      // @ts-expect-error no default, so undefined is possible
      const defined: string | number = result;

      expect([typed, defined]).toEqual([undefined, undefined]);
    });

    it('drops undefined after a literal true last pair', () => {
      const result = cond([flag, () => 'a'], [true, null]);
      const typed: string | null = result;

      expect(typed).toBeNull();
    });

    it('keeps undefined when the last when is not a literal true', () => {
      const always = true as boolean;
      const result = cond([flag, 'a'], [always, 'b']);
      // @ts-expect-error a boolean last when does not prove a match
      const defined: string = result;

      expect(defined).toBe('b');
    });

    it('gives a function type through a thunk', () => {
      const result = cond([true, () => (x: number) => x * 2]);
      const fn: (x: number) => number = result;

      expect(fn(2)).toBe(4);
    });

    it('rejects calling the result of an unwrapped function then', () => {
      const log = (): void => undefined;
      const result = cond([true, log]);

      // @ts-expect-error the unwrapped function was called, so the result is its return value
      expect(() => result()).toThrow(TypeError);
    });
  });
});
