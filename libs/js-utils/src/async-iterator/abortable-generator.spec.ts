import { abortableGenerator } from './abortable-generator';
import { AbortableQueue } from './abortable-queue';

/** A generator over a queue whose `ended` signal the test can inspect */
function setup(signal?: AbortSignal) {
  const state = { ended: undefined as AbortSignal | undefined, queue: undefined as AbortableQueue<number> | undefined };
  const generator = abortableGenerator(signal, ended => {
    state.ended = ended;
    state.queue = new AbortableQueue<number>({ signal: ended });

    return state.queue;
  });

  return { generator, state };
}

describe('abortableGenerator', () => {
  it('yields the values of the body, which is called at once', async () => {
    const { generator, state } = setup();

    expect(state.queue).toBeDefined();
    state.queue!.push(1);

    expect((await generator.next()).value).toBe(1);
    await generator.return();
  });

  it('ends a waiting next() when the caller signal aborts', async () => {
    const controller = new AbortController();
    const { generator, state } = setup(controller.signal);
    const waiting = generator.next();

    controller.abort();

    await expect(waiting).resolves.toEqual({ done: true, value: undefined });
    expect(state.ended!.aborted).toBe(true);
  });

  it('ends a waiting next() on return()', async () => {
    const { generator, state } = setup();
    const waiting = generator.next();

    await generator.return();

    await expect(waiting).resolves.toEqual({ done: true, value: undefined });
    expect(state.ended!.aborted).toBe(true);
  });

  it('aborts ended on return() before the first next()', async () => {
    const { generator, state } = setup();

    await generator.return();

    expect(state.ended!.aborted).toBe(true);
  });

  it('aborts ended on break', async () => {
    const { generator, state } = setup();

    setTimeout(() => state.queue!.push(1));

    for await (const _ of generator) {
      break;
    }

    expect(state.ended!.aborted).toBe(true);
  });

  it('aborts ended when the body finishes', async () => {
    let ended: AbortSignal | undefined;
    const generator = abortableGenerator(undefined, async function* (signal) {
      ended = signal;
      yield 1;
    });

    await expect(generator.next()).resolves.toEqual({ done: false, value: 1 });
    await expect(generator.next()).resolves.toEqual({ done: true, value: undefined });
    expect(ended!.aborted).toBe(true);
  });

  it('does not abort the caller signal', async () => {
    const controller = new AbortController();
    const { generator } = setup(controller.signal);

    await generator.return();

    expect(controller.signal.aborted).toBe(false);
  });
});
