import { linkedAbortController } from './linked-abort-controller';

describe('linkedAbortController', () => {
  it('aborts when the parent aborts, with its reason', () => {
    const parent = new AbortController();
    const controller = linkedAbortController(parent.signal);

    parent.abort('stop');

    expect(controller.signal.aborted).toBe(true);
    expect(controller.signal.reason).toBe('stop');
  });

  it('is aborted at once when the parent already is', () => {
    expect(linkedAbortController(AbortSignal.abort('done')).signal.reason).toBe('done');
  });

  it('aborts on its own without touching the parent', () => {
    const parent = new AbortController();
    const controller = linkedAbortController(parent.signal);

    controller.abort();

    expect(controller.signal.aborted).toBe(true);
    expect(parent.signal.aborted).toBe(false);
  });

  it('stops listening to the parent once it aborted', () => {
    const parent = new AbortController();
    const add = jest.spyOn(parent.signal, 'addEventListener');

    linkedAbortController(parent.signal).abort();

    expect((add.mock.calls[0]?.[2] as AddEventListenerOptions).signal?.aborted).toBe(true);
  });

  it('is a plain controller without a parent', () => {
    const controller = linkedAbortController();

    expect(controller.signal.aborted).toBe(false);
    controller.abort();
    expect(controller.signal.aborted).toBe(true);
  });
});
