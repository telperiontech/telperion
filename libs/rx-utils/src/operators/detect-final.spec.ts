import { concat, EMPTY, firstValueFrom, type Observable, of, throwError, toArray } from 'rxjs';

import { detectFinal } from './detect-final';

describe('detectFinal', () => {
  const final = (error: unknown) => (error === 'refused' ? 'refused' : null);

  const detect = (source: Observable<unknown>, classify: Parameters<typeof detectFinal>[0] = final) =>
    firstValueFrom(source.pipe(detectFinal(classify), toArray()));

  it('emits the reason of a final error and completes', async () => {
    await expect(detect(concat(of(1, 2), throwError(() => 'refused')))).resolves.toEqual(['refused']);
  });

  it('drops values, completion and errors that are not final', async () => {
    await expect(detect(of(1, 2))).resolves.toEqual([]);
    await expect(detect(concat(of(1), throwError(() => 'offline')))).resolves.toEqual([]);
  });

  it('takes a classifier that answers with a Promise or an Observable', async () => {
    const refused = throwError(() => 'refused');

    await expect(detect(refused, async error => final(error))).resolves.toEqual(['refused']);
    await expect(detect(refused, error => of(final(error), 'second'))).resolves.toEqual(['refused']);
    await expect(detect(refused, () => EMPTY)).resolves.toEqual([]);
    await expect(detect(refused, () => of(undefined))).resolves.toEqual([]);
  });

  it('passes on an error of the classifier', async () => {
    const classify = () => {
      throw new Error('cannot classify');
    };

    await expect(firstValueFrom(throwError(() => 'refused').pipe(detectFinal(classify)))).rejects.toThrow('cannot classify');
  });
});
