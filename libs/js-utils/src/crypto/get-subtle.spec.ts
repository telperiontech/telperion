import { getSubtle } from './get-subtle';

describe('Get Subtle Function', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');

  afterEach(() => {
    if (descriptor) {
      Object.defineProperty(globalThis, 'crypto', descriptor);
    }
  });

  it('should return the environment SubtleCrypto', () => {
    expect(getSubtle()).toBe(globalThis.crypto.subtle);
  });

  it.each([
    ['crypto is missing', undefined],
    ['crypto.subtle is missing (not a secure context)', {}],
  ])('should throw a clear error when %s', (_, crypto) => {
    Object.defineProperty(globalThis, 'crypto', { value: crypto, configurable: true, writable: true });

    expect(() => getSubtle()).toThrow(/crypto\.subtle.*secure contexts/);
  });
});
