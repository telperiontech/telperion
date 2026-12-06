import { asyncMap } from './async-map';
import { timeout } from '../promise/timeout';

type Equals<A, B> = (<X>() => X extends A ? 1 : 2) extends (<X>() => X extends B ? 1 : 2) ? true : false;

function assertType<T extends true>(): T | void {
  return;
}

describe('AsyncMap Function', () => {
  it('should map asynchronous', async () => {
    const foo = [1, 2, 3];
    const result = await asyncMap(foo, async value => timeout(Math.random() * 100).then(() => value + 1));

    expect(result).toEqual([2, 3, 4]);
  });

  it('should keep the order when later items resolve first', async () => {
    const result = await asyncMap([30, 20, 10], async value => timeout(value).then(() => value));

    expect(result).toEqual([30, 20, 10]);
  });

  it('should map a promised array', async () => {
    const result = await asyncMap(Promise.resolve([1, 2, 3]), async value => value * 2);

    expect(result).toEqual([2, 4, 6]);
  });

  it('should accept a synchronous mapper', async () => {
    const result = await asyncMap([1, 2, 3], value => `${value}`);

    expect(result).toEqual(['1', '2', '3']);
  });

  it('should accept a promised array with a synchronous mapper', async () => {
    const result = await asyncMap(timeout(10).then(() => ['a', 'b']), value => value.toUpperCase());

    expect(result).toEqual(['A', 'B']);
  });

  it('should accept a mapper that mixes values and promises', async () => {
    const result = await asyncMap([1, 2, 3, 4], value => (value % 2 ? value : Promise.resolve(value * 10)));

    expect(result).toEqual([1, 20, 3, 40]);
  });

  it('should pass index and the resolved array to the mapper', async () => {
    const source = ['a', 'b', 'c'];
    const calls: [string, number, string[]][] = [];

    await asyncMap(Promise.resolve(source), (value, index, array) => calls.push([value, index, array]));

    expect(calls).toEqual([['a', 0, source], ['b', 1, source], ['c', 2, source]]);
    expect(calls[0][2]).toBe(source);
  });

  it('should resolve an empty array', async () => {
    expect(await asyncMap(Promise.resolve([] as number[]), value => value)).toEqual([]);
  });

  it('should reject when the promised array rejects, without calling the mapper', async () => {
    const mapper = jest.fn();

    await expect(asyncMap(Promise.reject(new Error('no array')), mapper)).rejects.toThrow('no array');
    expect(mapper).not.toHaveBeenCalled();
  });

  it('should reject when an async mapper rejects', async () => {
    await expect(asyncMap([1, 2], async value => {
      throw new Error(`failed ${value}`);
    })).rejects.toThrow('failed 1');
  });

  it('should reject when a synchronous mapper throws', async () => {
    await expect(asyncMap([1], () => {
      throw new Error('sync failure');
    })).rejects.toThrow('sync failure');
  });

  it('should infer the unwrapped result type', () => {
    const fromAsync = asyncMap([1], async value => `${value}`);
    const fromSync = asyncMap(Promise.resolve([1]), value => value > 0);
    const fromExplicit = asyncMap<number, string>([1], async value => `${value}`);

    assertType<Equals<typeof fromAsync, Promise<string[]>>>();
    assertType<Equals<typeof fromSync, Promise<boolean[]>>>();
    assertType<Equals<typeof fromExplicit, Promise<string[]>>>();

    return Promise.all([fromAsync, fromSync, fromExplicit]);
  });
});
