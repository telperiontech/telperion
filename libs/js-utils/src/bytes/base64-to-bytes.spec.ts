import { base64ToBytes } from './base64-to-bytes';

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe('Base64 To Bytes Function', () => {
  // RFC 4648 §10
  it.each([
    ['', ''],
    ['Zg==', 'f'],
    ['Zm8=', 'fo'],
    ['Zm9v', 'foo'],
    ['Zm9vYg==', 'foob'],
    ['Zm9vYmE=', 'fooba'],
    ['Zm9vYmFy', 'foobar'],
  ])('should decode the RFC 4648 vector %j into %j', (input, expected) => {
    expect(text(base64ToBytes(input))).toBe(expected);
  });

  it.each([
    ['Zg', 'f'],
    ['Zm8', 'fo'],
    ['Zm9vYmE', 'fooba'],
  ])('should decode the unpadded %j into %j', (input, expected) => {
    expect(text(base64ToBytes(input))).toBe(expected);
  });

  it('should decode every byte value', () => {
    expect(base64ToBytes('AAECA/z9/v8=')).toEqual(new Uint8Array([0, 1, 2, 3, 252, 253, 254, 255]));
  });

  it.each(['Z', 'Zm9v!', '-_8'])('should throw on the invalid input %j', (input) => {
    expect(() => base64ToBytes(input)).toThrow();
  });

  it('should use the native Uint8Array.fromBase64 when the engine has it', () => {
    const fromBase64 = jest.fn(() => new Uint8Array([1]));
    Object.defineProperty(Uint8Array, 'fromBase64', { value: fromBase64, configurable: true });

    try {
      expect(base64ToBytes('AQ==')).toEqual(new Uint8Array([1]));
      expect(fromBase64).toHaveBeenCalledWith('AQ==');
    } finally {
      delete (Uint8Array as { fromBase64?: unknown }).fromBase64;
    }
  });
});
