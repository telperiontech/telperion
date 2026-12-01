import { bytesToHex } from '../bytes/bytes-to-hex';
import { hexToBytes } from '../bytes/hex-to-bytes';
import { hmacSha256 } from './hmac-sha256';

const repeat = (byte: number, length: number) => new Uint8Array(length).fill(byte);

describe('HMAC SHA-256 Function', () => {
  // RFC 4231 §4 (test case 5 truncates the output, so it is left out)
  it.each([
    ['1', repeat(0x0b, 20), 'Hi There', 'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7'],
    ['2', 'Jefe', 'what do ya want for nothing?', '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843'],
    ['3', repeat(0xaa, 20), repeat(0xdd, 50), '773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe'],
    [
      '4',
      hexToBytes('0102030405060708090a0b0c0d0e0f10111213141516171819'),
      repeat(0xcd, 50),
      '82558a389a443c0ea4cc819899f2083a85f0faa3e578f8077a2e3ff46729665b',
    ],
    [
      '6',
      repeat(0xaa, 131),
      'Test Using Larger Than Block-Size Key - Hash Key First',
      '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54',
    ],
    [
      '7',
      repeat(0xaa, 131),
      'This is a test using a larger than block-size key and a larger than block-size data. The key needs to be hashed before being used by the HMAC algorithm.',
      '9b09ffa71b942fcb27635fbcd5b0e944bfdc63644f0713938a7f51535c3a35e2',
    ],
  ])('should match RFC 4231 test case %s', async (_, key, data, expected) => {
    expect(bytesToHex(await hmacSha256(key, data))).toBe(expected);
  });

  it('should sign a list of parts like their concatenation', async () => {
    const body = new TextEncoder().encode('{"event":"paid"}');
    const parts = await hmacSha256('secret', ['1700000000:', body]);
    const whole = await hmacSha256('secret', '1700000000:{"event":"paid"}');

    expect(parts).toEqual(whole);
    expect(await hmacSha256('secret', [])).toEqual(await hmacSha256('secret', ''));
  });

  it('should treat a string key as UTF-8, like its encoded bytes', async () => {
    expect(await hmacSha256('şifre', 'data')).toEqual(await hmacSha256(new TextEncoder().encode('şifre'), 'data'));
  });

  it('should sign only the bytes of offset views', async () => {
    const view = new TextEncoder().encode('xxHi Therexx').subarray(2, 10);

    expect(bytesToHex(await hmacSha256(repeat(0x0b, 20), view))).toBe(
      'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7',
    );
  });
});
