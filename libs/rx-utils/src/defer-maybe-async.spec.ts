import { lastValueFrom, type Observable, of, toArray } from 'rxjs';

import { deferMaybeAsync } from './defer-maybe-async';

const values = <T>(source: Observable<T>) => lastValueFrom(source.pipe(toArray()));

describe('deferMaybeAsync', () => {
  it('emits a plain value returned by the factory', async () => {
    await expect(values(deferMaybeAsync(() => 42))).resolves.toEqual([42]);
  });

  it('emits the resolved value of a returned Promise', async () => {
    await expect(values(deferMaybeAsync(async () => 'done'))).resolves.toEqual(['done']);
  });

  it('emits the values of a returned Observable', async () => {
    const lifted: Observable<number> = deferMaybeAsync(() => of(1, 2, 3));

    await expect(values(lifted)).resolves.toEqual([1, 2, 3]);
  });

  it('emits arrays and strings whole', async () => {
    await expect(values(deferMaybeAsync(() => [1, 2]))).resolves.toEqual([[1, 2]]);
    await expect(values(deferMaybeAsync(() => 'abc'))).resolves.toEqual(['abc']);
  });

  it('does not call the factory before subscription', () => {
    const factory = jest.fn(() => 1);

    deferMaybeAsync(factory);

    expect(factory).not.toHaveBeenCalled();
  });

  it('calls the factory again for each subscription', async () => {
    let calls = 0;
    const source = deferMaybeAsync(() => ++calls);

    await expect(values(source)).resolves.toEqual([1]);
    await expect(values(source)).resolves.toEqual([2]);
  });

  it('errors instead of throwing when the factory throws', async () => {
    const source = deferMaybeAsync((): number => {
      throw new Error('thrown');
    });

    await expect(lastValueFrom(source)).rejects.toThrow('thrown');
  });

  it('errors when the returned Promise rejects', async () => {
    await expect(lastValueFrom(deferMaybeAsync(() => Promise.reject(new Error('rejected'))))).rejects.toThrow('rejected');
  });
});
