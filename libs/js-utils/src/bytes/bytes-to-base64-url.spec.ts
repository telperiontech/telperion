import { base64UrlToBytes } from './base64-url-to-bytes';
import { bytesToBase64Url } from './bytes-to-base64-url';

describe('Bytes To Base64 Url Function', () => {
  it.each([
    ['', ''],
    ['f', 'Zg'],
    ['fo', 'Zm8'],
    ['foo', 'Zm9v'],
    ['foob', 'Zm9vYg'],
    ['fooba', 'Zm9vYmE'],
    ['foobar', 'Zm9vYmFy'],
  ])('should encode %j into the unpadded %j', (input, expected) => {
    expect(bytesToBase64Url(new TextEncoder().encode(input))).toBe(expected);
  });

  it('should use the URL-safe alphabet', () => {
    expect(bytesToBase64Url(new Uint8Array([251, 255, 191]))).toBe('-_-_');
  });

  it('should round-trip arrays larger than one chunk', () => {
    const bytes = Uint8Array.from({ length: 100_001 }, (_, index) => (index * 7) % 256);
    const encoded = bytesToBase64Url(bytes);

    expect(encoded).toMatch(/^[\w-]*$/);
    expect(base64UrlToBytes(encoded)).toEqual(bytes);
  });
});
