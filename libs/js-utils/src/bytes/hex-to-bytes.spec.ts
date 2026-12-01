import { bytesToHex } from './bytes-to-hex';
import { hexToBytes } from './hex-to-bytes';

describe('Hex To Bytes Function', () => {
  it.each([
    ['', []],
    ['00', [0]],
    ['000f10ff', [0, 15, 16, 255]],
    ['DEADBEEF', [0xde, 0xad, 0xbe, 0xef]],
    ['DeadBeef', [0xde, 0xad, 0xbe, 0xef]],
  ])('should decode %j into %j', (input, expected) => {
    expect(hexToBytes(input)).toEqual(new Uint8Array(expected));
  });

  it('should decode the RFC 4648 base16 vector', () => {
    expect(new TextDecoder().decode(hexToBytes('666F6F626172'))).toBe('foobar');
  });

  it.each(['abc', '0g', '0x00', 'de ad', '-1'])('should throw a SyntaxError on %j', (input) => {
    expect(() => hexToBytes(input)).toThrow(SyntaxError);
  });

  it('should round-trip large arrays', () => {
    const bytes = Uint8Array.from({ length: 100_000 }, (_, index) => (index * 13) % 256);

    expect(hexToBytes(bytesToHex(bytes))).toEqual(bytes);
  });
});
