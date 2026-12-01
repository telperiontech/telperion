import { base64UrlToBytes } from './base64-url-to-bytes';

describe('Base64 Url To Bytes Function', () => {
  it.each([
    ['-_8', 'URL-safe, unpadded'],
    ['-_8=', 'URL-safe, padded'],
    ['+/8', 'standard, unpadded'],
    ['+/8=', 'standard, padded'],
  ])('should decode %j (%s)', (input) => {
    expect(base64UrlToBytes(input)).toEqual(new Uint8Array([251, 255]));
  });

  it('should decode the RFC 4648 vectors without padding', () => {
    expect(new TextDecoder().decode(base64UrlToBytes('Zm9vYmE'))).toBe('fooba');
  });

  it('should decode an empty string into no bytes', () => {
    expect(base64UrlToBytes('')).toEqual(new Uint8Array());
  });

  it('should throw on invalid input', () => {
    expect(() => base64UrlToBytes('a!b')).toThrow();
  });
});
