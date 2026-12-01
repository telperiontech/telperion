import { bytesToHex } from './bytes-to-hex';

describe('Bytes To Hex Function', () => {
  it.each([
    [[], ''],
    [[0], '00'],
    [[0, 15, 16, 255], '000f10ff'],
    [[0xde, 0xad, 0xbe, 0xef], 'deadbeef'],
  ])('should encode %j into %j', (bytes, expected) => {
    expect(bytesToHex(new Uint8Array(bytes))).toBe(expected);
  });

  it('should encode the RFC 4648 base16 vector in lowercase', () => {
    expect(bytesToHex(new TextEncoder().encode('foobar'))).toBe('666f6f626172');
  });

  it('should encode large arrays', () => {
    const bytes = Uint8Array.from({ length: 256 * 400 }, (_, index) => index % 256);
    const hex = bytesToHex(bytes);

    expect(hex).toHaveLength(256 * 400 * 2);
    expect(hex.slice(0, 6)).toBe('000102');
    expect(hex.slice(-4)).toBe('feff');
  });
});
