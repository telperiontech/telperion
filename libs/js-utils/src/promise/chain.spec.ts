import { chain } from './chain';

describe('Chain Function', () => {
  it('should run promise returning functions in order and resolve with the last value', async () => {
    const calls: string[] = [];
    const step = (name: string, ms: number) => () =>
      new Promise<string>((resolve) => setTimeout(() => (calls.push(name), resolve(name)), ms));

    await expect(chain([step('a', 20), step('b', 0), step('c', 10)])).resolves.toBe('c');
    expect(calls).toEqual(['a', 'b', 'c']);
  });

  it('should resolve with null when called without steps and a seed', async () => {
    await expect(chain([])).resolves.toBeNull();
  });

  it('should thread the state through async and sync steps', async () => {
    const result = await chain<readonly number[]>(
      [(list) => [...list, 1], async (list) => [...list, 2], (list) => Promise.resolve([...list, list.length])],
      [0],
    );

    expect(result).toEqual([0, 1, 2, 3]);
  });

  it('should resolve with the seed when there are no steps', async () => {
    const seed = { value: 1 };

    await expect(chain([], seed)).resolves.toBe(seed);
  });

  it('should stop at a rejection and skip later steps', async () => {
    const later = jest.fn((n: number) => n);

    await expect(
      chain<number>(
        [
          (n) => n + 1,
          () => {
            throw new Error('boom');
          },
          later,
        ],
        0,
      ),
    ).rejects.toThrow('boom');
    await expect(chain<number>([() => Promise.reject(new Error('async boom')), later], 0)).rejects.toThrow('async boom');
    expect(later).not.toHaveBeenCalled();
  });

  it('should be available as Promise.chain', async () => {
    await import('./static/chain');

    await expect(Promise.chain([(n: number) => n * 3], 2)).resolves.toBe(6);
  });
});
