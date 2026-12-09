import { concat, defer, EMPTY, firstValueFrom, of, throwError, toArray } from 'rxjs';

import { retryUnlessFinal } from './retry-unless-final';

describe('retryUnlessFinal', () => {
  const final = (error: unknown) => (error === 'refused' ? 'refused' : null);

  it('retries an error that is not final, after the delay', async () => {
    jest.useFakeTimers();
    let subscriptions = 0;
    const source = defer(() => (subscriptions++, throwError(() => 'offline')));
    const subscription = source.pipe(retryUnlessFinal(final, attempt => attempt * 1000)).subscribe({ error: () => undefined });

    try {
      await jest.advanceTimersByTimeAsync(999);
      expect(subscriptions).toBe(1);
      await jest.advanceTimersByTimeAsync(1);
      expect(subscriptions).toBe(2);
      await jest.advanceTimersByTimeAsync(1999);
      expect(subscriptions).toBe(2);
      await jest.advanceTimersByTimeAsync(1);
      expect(subscriptions).toBe(3);
    } finally {
      subscription.unsubscribe();
      jest.useRealTimers();
    }
  });

  it('passes a final error on without waiting', async () => {
    const delay = jest.fn(() => 1000);

    await expect(firstValueFrom(concat(of(1), throwError(() => 'refused')).pipe(retryUnlessFinal(final, delay), toArray())))
      .rejects.toBe('refused');
    expect(delay).not.toHaveBeenCalled();
  });

  it('gives the delay the attempt and the error', async () => {
    const delay = jest.fn(() => 0);
    const errors = ['offline', 'timeout', 'refused'];

    await expect(firstValueFrom(defer(() => throwError(() => errors.shift())).pipe(retryUnlessFinal(final, delay)))).rejects.toBe('refused');
    expect(delay.mock.calls).toEqual([[1, 'offline'], [2, 'timeout']]);
  });

  it('counts attempts from 1 again after a value', async () => {
    const attempts: number[] = [];
    const runs = [
      throwError(() => 'offline'),
      throwError(() => 'offline'),
      concat(of('value'), throwError(() => 'offline')),
      throwError(() => 'offline'),
      throwError(() => 'refused'),
    ];
    const source = defer(() => runs.shift() ?? EMPTY);

    await expect(firstValueFrom(source.pipe(retryUnlessFinal(final, attempt => (attempts.push(attempt), 0)), toArray())))
      .rejects.toBe('refused');
    expect(attempts).toEqual([1, 2, 1, 2]);
  });

  it('takes a classifier that answers with a Promise or an Observable', async () => {
    const attempts = (classify: Parameters<typeof retryUnlessFinal>[0]) => {
      const errors = ['offline', 'offline', 'refused'];

      return firstValueFrom(defer(() => throwError(() => errors.shift())).pipe(retryUnlessFinal(classify, () => 0)));
    };

    await expect(attempts(async error => final(error))).rejects.toBe('refused');
    await expect(attempts(error => of(final(error)))).rejects.toBe('refused');
  });

  it('retries when the classifier completes without an answer', async () => {
    const errors = ['offline', 'refused'];
    const classify = (error: unknown) => (error === 'refused' ? of('refused') : EMPTY);

    await expect(firstValueFrom(defer(() => throwError(() => errors.shift())).pipe(retryUnlessFinal(classify, () => 0))))
      .rejects.toBe('refused');
    expect(errors).toEqual([]);
  });

  it('passes on an error of the classifier', async () => {
    const classify = () => {
      throw new Error('cannot classify');
    };

    await expect(firstValueFrom(throwError(() => 'offline').pipe(retryUnlessFinal(classify, () => 0))))
      .rejects.toThrow('cannot classify');
  });

  it('passes values and completion through', async () => {
    await expect(firstValueFrom(of(1, 2, 3).pipe(retryUnlessFinal(final, () => 0), toArray()))).resolves.toEqual([1, 2, 3]);
  });
});

