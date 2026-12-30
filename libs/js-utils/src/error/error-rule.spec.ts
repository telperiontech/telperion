import { errorNamed, errorOf, errorRules } from './error-rule';

class TransferError extends Error {
  constructor(readonly reason: string) {
    super(`transfer: ${reason}`);
  }
}

class RefusedError extends TransferError {}

describe('errorOf', () => {
  it('words the errors of a class and its subclasses', () => {
    const rule = errorOf(TransferError, ({ reason }) => `Stopped: ${reason}`);

    expect(rule(new TransferError('full'))).toBe('Stopped: full');
    expect(rule(new RefusedError('no'))).toBe('Stopped: no');
    expect(rule(new Error('full'))).toBeNull();
    expect(rule(undefined)).toBeNull();
  });

  it('takes a text, and passes on what the function has no words for', () => {
    const texts: Record<string, string> = { full: 'The disk is full.' };
    const rule = errorOf(TransferError, ({ reason }) => texts[reason]);

    expect(errorOf(TransferError, 'Stopped.')(new TransferError('x'))).toBe('Stopped.');
    expect(rule(new TransferError('full'))).toBe('The disk is full.');
    expect(rule(new TransferError('x'))).toBeNull();
  });
});

describe('errorNamed', () => {
  const rule = errorNamed({ NotAllowedError: 'Allow the camera.', TypeError: ({ message }) => `Bug: ${message}` });

  it('words errors by their name, also plain ones', () => {
    expect(rule(new DOMException('denied', 'NotAllowedError'))).toBe('Allow the camera.');
    expect(rule(new TypeError('x'))).toBe('Bug: x');
    expect(rule({ name: 'NotAllowedError' })).toBe('Allow the camera.');
  });

  it('knows nothing else', () => {
    expect([new Error('x'), { name: 'toString' }, { name: 1 }, 'NotAllowedError', null, undefined].map(rule)).toEqual(Array(6).fill(null));
  });
});

describe('errorRules', () => {
  it('asks in order until one has words', () => {
    const last = jest.fn(() => 'Last');
    const rule = errorRules([errorOf(RefusedError, 'Refused'), errorRules([() => undefined, errorOf(TransferError, 'Transfer')]), last]);

    expect(rule(new RefusedError('x'))).toBe('Refused');
    expect(rule(new TransferError('x'))).toBe('Transfer');
    expect(last).not.toHaveBeenCalled();
    expect(rule('x')).toBe('Last');
  });

  it('takes one rule without a list, and keeps an empty text as an answer', () => {
    expect(errorRules(() => '')('x')).toBe('');
    expect(errorRules([])('x')).toBeNull();
    expect(errorRules([() => '', () => 'x'])('x')).toBe('');
  });
});
