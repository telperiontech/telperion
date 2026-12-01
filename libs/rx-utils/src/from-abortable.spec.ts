import { firstValueFrom, lastValueFrom, take, toArray } from 'rxjs';

import { fromAbortable } from './from-abortable';

/** Lets pending promises and their callbacks run */
const flush = () => new Promise<void>(resolve => setTimeout(resolve));

/** Resolves when the signal aborts */
const aborted = (signal: AbortSignal) => new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }));

describe('fromAbortable', () => {
  it('emits the values of the iterable and completes with it', async () => {
    const values = fromAbortable(async function* () {
      yield 1;
      yield 2;
    });

    await expect(lastValueFrom(values.pipe(toArray()))).resolves.toEqual([1, 2]);
  });

  it('aborts on unsubscribe, ending an iterator that waits forever', async () => {
    const signals: AbortSignal[] = [];
    const cleanup = jest.fn();
    const values = fromAbortable(async function* (signal) {
      signals.push(signal);

      try {
        yield 'first';
        await aborted(signal); // never yields again on its own
      } finally {
        cleanup();
      }
    });

    await expect(firstValueFrom(values)).resolves.toBe('first');
    await flush();

    expect(signals[0]!.aborted).toBe(true);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('creates a new iterable with a new signal for each subscription', async () => {
    const factory = jest.fn(async function* (signal: AbortSignal) {
      yield signal;
    });
    const values = fromAbortable(factory);
    const [a, b] = await Promise.all([firstValueFrom(values), firstValueFrom(values)]);

    expect(factory).toHaveBeenCalledTimes(2);
    expect(a).not.toBe(b);
  });

  it('does not call the factory before subscription', () => {
    const factory = jest.fn(async function* () {
      yield 1;
    });

    fromAbortable(factory);

    expect(factory).not.toHaveBeenCalled();
  });

  it('errors with the error of the iterable and aborts', async () => {
    const signals: AbortSignal[] = [];
    const values = fromAbortable(async function* (signal) {
      signals.push(signal);
      yield 1;
      throw new Error('broken');
    });

    await expect(lastValueFrom(values)).rejects.toThrow('broken');
    expect(signals[0]!.aborted).toBe(true);
  });

  it('aborts when an operator downstream ends the subscription', async () => {
    const signals: AbortSignal[] = [];
    const values = fromAbortable(async function* (signal) {
      signals.push(signal);
      yield 1;
      yield 2;
      await aborted(signal);
    });

    await expect(lastValueFrom(values.pipe(take(2), toArray()))).resolves.toEqual([1, 2]);
    expect(signals[0]!.aborted).toBe(true);
  });
});
