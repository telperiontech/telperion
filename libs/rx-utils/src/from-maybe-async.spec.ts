import { lastValueFrom, type Observable, of, throwError, toArray } from 'rxjs';

import { fromMaybeAsync } from './from-maybe-async';

const values = <T>(source: Observable<T>) => lastValueFrom(source.pipe(toArray()));

describe('fromMaybeAsync', () => {
  it('emits a plain value once and completes', async () => {
    await expect(values(fromMaybeAsync(42))).resolves.toEqual([42]);
  });

  it('emits the resolved value of a Promise', async () => {
    await expect(values(fromMaybeAsync(Promise.resolve('done')))).resolves.toEqual(['done']);
  });

  it('returns an Observable as it is', async () => {
    const source = of(1, 2, 3);
    const lifted: Observable<number> = fromMaybeAsync(source);

    expect(lifted).toBe(source);
    await expect(values(lifted)).resolves.toEqual([1, 2, 3]);
  });

  it('emits an array whole instead of splitting it', async () => {
    await expect(values(fromMaybeAsync([1, 2]))).resolves.toEqual([[1, 2]]);
  });

  it('emits a string whole instead of splitting it into characters', async () => {
    await expect(values(fromMaybeAsync('abc'))).resolves.toEqual(['abc']);
  });

  it('emits an array resolved by a Promise whole', async () => {
    await expect(values(fromMaybeAsync(Promise.resolve(['a', 'b'])))).resolves.toEqual([['a', 'b']]);
  });

  it('emits undefined and null as values', async () => {
    await expect(values(fromMaybeAsync<undefined | null>(undefined))).resolves.toEqual([undefined]);
    await expect(values(fromMaybeAsync<undefined | null>(null))).resolves.toEqual([null]);
  });

  it('errors when the Promise rejects', async () => {
    await expect(lastValueFrom(fromMaybeAsync(Promise.reject(new Error('rejected'))))).rejects.toThrow('rejected');
  });

  it('errors when the Observable errors', async () => {
    await expect(lastValueFrom(fromMaybeAsync(throwError(() => new Error('broken'))))).rejects.toThrow('broken');
  });
});
