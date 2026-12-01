import { untilAborted } from './until-aborted';

describe('untilAborted', () => {
  it('resolves with the value when the promise settles first', async () => {
    await expect(untilAborted(Promise.resolve(42), new AbortController().signal)).resolves.toEqual({ value: 42 });
  });

  it('resolves with null when the signal aborts first', async () => {
    const controller = new AbortController();
    const waiting = untilAborted(new Promise(() => undefined), controller.signal);

    controller.abort();

    await expect(waiting).resolves.toBeNull();
  });

  it('resolves with null at once for an aborted signal', async () => {
    await expect(untilAborted(new Promise(() => undefined), AbortSignal.abort())).resolves.toBeNull();
  });

  it('rejects when the promise rejects first', async () => {
    await expect(untilAborted(Promise.reject(new Error('denied')), new AbortController().signal)).rejects.toThrow('denied');
  });

  it('waits for the promise without a signal', async () => {
    await expect(untilAborted(Promise.resolve('x'))).resolves.toEqual({ value: 'x' });
  });

  it('stops listening to the signal once settled', async () => {
    const controller = new AbortController();
    const add = jest.spyOn(controller.signal, 'addEventListener');

    await untilAborted(Promise.resolve(1), controller.signal);

    expect((add.mock.calls[0]?.[2] as AddEventListenerOptions).signal?.aborted).toBe(true);
  });
});
