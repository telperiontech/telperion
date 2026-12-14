import { catchInstance } from './catch-instance';

class NotFoundError extends Error {
  constructor(readonly what: string) {
    super(`${what} was not found`);
  }
}

class GoneError extends NotFoundError {}

abstract class DomainError extends Error {}

class ConflictError extends DomainError {}

describe('Catch Instance Function', () => {
  it('should turn an instance of the class into the answer of the handler', async () => {
    const result = await Promise.reject(new NotFoundError('user')).catch(catchInstance(NotFoundError, ({ what }) => what));

    expect(result).toBe('user');
  });

  it('should handle instances of a subclass', async () => {
    const result = await Promise.reject(new GoneError('page')).catch(catchInstance(NotFoundError, error => error.message));

    expect(result).toBe('page was not found');
  });

  it('should take an abstract class', async () => {
    const result = await Promise.reject(new ConflictError('taken')).catch(catchInstance(DomainError, ({ message }) => message));

    expect(result).toBe('taken');
  });

  it('should let any other error pass as it is', async () => {
    const error = new TypeError('network');
    const handle = jest.fn(() => null);

    await expect(Promise.reject(error).catch(catchInstance(NotFoundError, handle))).rejects.toBe(error);
    expect(handle).not.toHaveBeenCalled();
  });

  it.each([[undefined], [null], ['text'], [0], [{ message: 'plain' }]])('should let the non-error %p pass', async value => {
    await expect(Promise.reject(value).catch(catchInstance(Error, () => 'handled'))).rejects.toBe(value);
  });

  it('should not handle an instance of a parent class', async () => {
    const error = new NotFoundError('user');

    await expect(Promise.reject(error).catch(catchInstance(GoneError, () => null))).rejects.toBe(error);
  });

  it('should leave a resolved promise as it is', async () => {
    const result: string | null = await Promise.resolve('value').catch(catchInstance(NotFoundError, () => null));

    expect(result).toBe('value');
  });

  it('should resolve with what a promise from the handler resolves with', async () => {
    const result = await Promise.reject(new NotFoundError('user')).catch(catchInstance(NotFoundError, () => Promise.resolve(1)));

    expect(result).toBe(1);
  });

  it('should reject with what the handler throws', async () => {
    const thrown = new Error('from handler');
    const promise = Promise.reject(new NotFoundError('user')).catch(
      catchInstance(NotFoundError, () => {
        throw thrown;
      }),
    );

    await expect(promise).rejects.toBe(thrown);
  });

  it('should chain to handle several classes', async () => {
    const handled = (error: unknown) =>
      Promise.reject(error)
        .catch(catchInstance(ConflictError, () => 'conflict'))
        .catch(catchInstance(NotFoundError, () => 'not found'));

    await expect(handled(new ConflictError())).resolves.toBe('conflict');
    await expect(handled(new NotFoundError('user'))).resolves.toBe('not found');
    await expect(handled(new RangeError('other'))).rejects.toBeInstanceOf(RangeError);
  });

  it('should work in a catch block', () => {
    const handler = catchInstance(NotFoundError, ({ what }) => what);

    expect(handler(new NotFoundError('user'))).toBe('user');
    expect(() => handler(new Error('other'))).toThrow('other');
  });
});
