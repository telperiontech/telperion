import * as nodeCrypto from 'node:crypto';

import { Buffer } from './buffer';
import { createHash, createHmac, timingSafeEqual } from './crypto';

describe('crypto', () => {
  describe('createHash', () => {
    /** Lengths around the 55/56/64-byte padding edges, and several blocks */
    const messages = [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000].map(length => nodeCrypto.randomBytes(length));

    it.each(messages.map(message => [message.length, message] as const))('hashes %i bytes with SHA-256 as Node does', (_, message) => {
      expect(createHash('sha256').update(message).digest()).toEqual(new Buffer(nodeCrypto.createHash('sha256').update(message).digest()));
    });

    it('hashes text as UTF-8, across updates, and answers hex as Nest reads it', () => {
      const node = nodeCrypto.createHash('sha256').update('çevik').update(Uint8Array.of(1, 2)).digest('hex');

      expect(createHash('SHA256').update('çevik').update(Uint8Array.of(1, 2)).digest('hex')).toBe(node);
    });

    it('returns a Buffer stand-in of 32 bytes', () => {
      expect(createHash('sha256').update('abc').digest()).toBeInstanceOf(Buffer);
      expect(createHash('sha256').digest('hex')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    });

    it('throws for other algorithms', () => {
      expect(() => createHash('md5')).toThrow("crypto.createHash('md5') is not available on this runtime");
    });
  });

  describe('timingSafeEqual', () => {
    it('compares bytes as Node does', () => {
      expect(timingSafeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 3))).toBe(true);
      expect(timingSafeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 4))).toBe(false);
      expect(timingSafeEqual(new Uint8Array(0), new Uint8Array(0))).toBe(true);
    });

    it('reads any view as its own bytes', () => {
      const bytes = Uint8Array.of(9, 1, 2, 9);

      expect(timingSafeEqual(bytes.subarray(1, 3), new DataView(Uint8Array.of(1, 2).buffer))).toBe(true);
    });

    it('throws a RangeError for different lengths, as Node does', () => {
      expect(() => timingSafeEqual(Uint8Array.of(1), Uint8Array.of(1, 2))).toThrow(RangeError);
    });
  });

  it('has no createHmac', () => {
    expect(() => createHmac()).toThrow('crypto.createHmac is not available on this runtime');
  });
});
