import { base64ToBytes } from './base64-to-bytes';
import { bytesToBase64 } from './bytes-to-base64';

describe('Bytes To Base64 Function', () => {
  // RFC 4648 §10
  it.each([
    ['', ''],
    ['f', 'Zg=='],
    ['fo', 'Zm8='],
    ['foo', 'Zm9v'],
    ['foob', 'Zm9vYg=='],
    ['fooba', 'Zm9vYmE='],
    ['foobar', 'Zm9vYmFy'],
  ])('should encode the RFC 4648 vector %j into %j', (input, expected) => {
    expect(bytesToBase64(new TextEncoder().encode(input))).toBe(expected);
  });

  it('should encode every byte value', () => {
    expect(bytesToBase64(new Uint8Array([0, 1, 2, 3, 252, 253, 254, 255]))).toBe('AAECA/z9/v8=');
  });

  it('should encode only the bytes of an offset view', () => {
    expect(bytesToBase64(new TextEncoder().encode('xxfooxx').subarray(2, 5))).toBe('Zm9v');
  });

  it('should round-trip arrays larger than one chunk', () => {
    const bytes = Uint8Array.from({ length: 200_003 }, (_, index) => (index * 31) % 256);

    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });

  it('should use the native Uint8Array.prototype.toBase64 when the engine has it', () => {
    const toBase64 = jest.fn(() => 'native');
    Object.defineProperty(Uint8Array.prototype, 'toBase64', { value: toBase64, configurable: true });

    try {
      const bytes = new Uint8Array([1]);

      expect(bytesToBase64(bytes)).toBe('native');
      expect(toBase64.mock.contexts[0]).toBe(bytes);
    } finally {
      delete (Uint8Array.prototype as { toBase64?: unknown }).toBase64;
    }
  });
});
