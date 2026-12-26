import { ByteLimitError, collectBytes } from './collect-bytes';

describe('Collect Bytes Function', () => {
  /** Yields the chunks, counting those asked for, and says when it was released */
  const source = (...chunks: number[][]) => {
    const seen = { asked: 0, released: false };

    async function* read() {
      try {
        for (const chunk of chunks) {
          seen.asked++;
          yield new Uint8Array(chunk);
        }
      } finally {
        seen.released = true;
      }
    }

    return { seen, chunks: read() };
  };

  it('should join the chunks in order', async () => {
    expect(await collectBytes(source([1, 2], [], [3]).chunks, { limit: 10 })).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('should read exactly up to the limit', async () => {
    expect(await collectBytes(source([1, 2], [3]).chunks, { limit: 3 })).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('should stop at the chunk that goes over the limit and release the source', async () => {
    const { seen, chunks } = source([1, 2], [3, 4], [5]);
    const error = await collectBytes(chunks, { limit: 3 }).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ByteLimitError);
    expect(error).toMatchObject({ name: 'ByteLimitError', limit: 3, message: 'The content is larger than 3 bytes' });
    expect(seen).toEqual({ asked: 2, released: true });
  });

  it('should take a plain iterable, also an empty one', async () => {
    expect(await collectBytes([new Uint8Array([1]), new Uint8Array([2])], { limit: 2 })).toEqual(new Uint8Array([1, 2]));
    expect(await collectBytes([], { limit: 0 })).toEqual(new Uint8Array());
  });

  it('should return an array of its own', async () => {
    const chunk = new Uint8Array([1, 2]);
    const bytes = await collectBytes([chunk], { limit: 2 });

    chunk.fill(9);

    expect(bytes).toEqual(new Uint8Array([1, 2]));
  });

  it('should reject with the error of the source', async () => {
    async function* failing() {
      yield new Uint8Array([1]);

      throw new Error('aborted');
    }

    await expect(collectBytes(failing(), { limit: 10 })).rejects.toThrow('aborted');
  });
});
