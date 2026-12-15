import { abortableGenerator } from './abortable-generator';
import { AbortableQueue } from './abortable-queue';
import { asyncIterableToReadableStream } from './async-iterable-to-readable-stream';

const readAll = async <T>(stream: ReadableStream<T>): Promise<T[]> => {
  const values: T[] = [];

  for await (const value of stream as unknown as AsyncIterable<T>) values.push(value);

  return values;
};
const tick = () => new Promise(resolve => setTimeout(resolve));

/** An iterable over 1, 2, 3… that records each `next()` and `return()` */
function counted() {
  const calls = { next: 0, return: 0 };
  const iterable: AsyncIterable<number> = {
    [Symbol.asyncIterator]: () => ({
      next: async () => ({ done: false, value: ++calls.next }),
      return: async () => (calls.return++, { done: true, value: undefined }),
    }),
  };

  return { calls, iterable };
}

describe('asyncIterableToReadableStream', () => {
  it('gives out the values in order, then closes when the iteration ends', async () => {
    async function* source() {
      yield* [1, 2, 3];
    }

    await expect(readAll(asyncIterableToReadableStream(source()))).resolves.toEqual([1, 2, 3]);
  });

  it('calls next() only while a read waits', async () => {
    const { calls, iterable } = counted();
    const reader = asyncIterableToReadableStream(iterable).getReader();

    await tick();
    expect(calls.next).toBe(0);

    await expect(reader.read()).resolves.toEqual({ done: false, value: 1 });
    await tick();
    expect(calls.next).toBe(1);

    await expect(reader.read()).resolves.toEqual({ done: false, value: 2 });
    await tick();
    expect(calls.next).toBe(2);
    await reader.cancel();
  });

  it('calls return() when the stream is cancelled', async () => {
    const { calls, iterable } = counted();
    const reader = asyncIterableToReadableStream(iterable).getReader();

    await reader.read();
    await reader.cancel('bye');

    expect(calls.return).toBe(1);
  });

  it('runs the finally block of a generator on cancel', async () => {
    let released = false;

    async function* source() {
      try {
        yield* [1, 2, 3];
      } finally {
        released = true;
      }
    }

    const reader = asyncIterableToReadableStream(source()).getReader();

    await reader.read();
    await reader.cancel();

    expect(released).toBe(true);
  });

  it('aborts the ended signal of an abortableGenerator source on cancel', async () => {
    let ended: AbortSignal | undefined;
    const source = abortableGenerator(undefined, signal => {
      const queue = new AbortableQueue<number>({ signal });

      ended = signal;
      queue.push(1);

      return queue;
    });
    const reader = asyncIterableToReadableStream(source).getReader();

    await reader.read();
    await reader.cancel();

    expect(ended!.aborted).toBe(true);
  });

  it('errors the stream with the iterator error', async () => {
    const error = new Error('boom');

    async function* source() {
      yield 1;

      throw error;
    }

    const reader = asyncIterableToReadableStream(source()).getReader();

    await expect(reader.read()).resolves.toEqual({ done: false, value: 1 });
    await expect(reader.read()).rejects.toBe(error);
  });

  it('errors the stream with the reason and calls return() when the signal aborts', async () => {
    const { calls, iterable } = counted();
    const controller = new AbortController();
    const reader = asyncIterableToReadableStream(iterable, { signal: controller.signal }).getReader();

    await reader.read();
    controller.abort('stop');

    await expect(reader.read()).rejects.toBe('stop');
    await tick();
    expect(calls.return).toBe(1);
  });

  it('errors at once with an aborted signal, without reading the source', async () => {
    const { calls, iterable } = counted();
    const reader = asyncIterableToReadableStream(iterable, { signal: AbortSignal.abort('done') }).getReader();

    await expect(reader.read()).rejects.toBe('done');
    expect(calls.next).toBe(0);
  });

  it('can be a Response body', async () => {
    async function* source() {
      yield* ['a', 'b'].map(text => new TextEncoder().encode(text));
    }

    await expect(new Response(asyncIterableToReadableStream(source())).text()).resolves.toBe('ab');
  });
});
