import { createHash, randomBytes, randomInt } from 'node:crypto';

import { bytesToHex } from '../bytes/bytes-to-hex';
import { toArrayBuffer } from '../bytes/to-array-buffer';
import { getSubtle } from './get-subtle';
import { Sha256 } from './sha256';

const ascii = (text: string) => new TextEncoder().encode(text);
const hashOf = (...chunks: Uint8Array[]) =>
  bytesToHex(chunks.reduce((hasher, chunk) => hasher.update(chunk), new Sha256()).digest());
const subtleOf = async (bytes: Uint8Array) =>
  bytesToHex(new Uint8Array(await getSubtle().digest('SHA-256', toArrayBuffer(bytes))));
/** Cuts the bytes at random points, with empty and block-sized chunks among them */
const randomSplit = (bytes: Uint8Array): Uint8Array[] => {
  const cuts = Array.from({ length: randomInt(0, 12) }, () => randomInt(0, bytes.length + 1))
    .concat(64, 128, 128)
    .filter((cut) => cut <= bytes.length)
    .sort((a, b) => a - b);

  return [0, ...cuts].map((start, index, starts) => bytes.subarray(start, starts[index + 1]));
};

describe('SHA-256 Hasher', () => {
  // NIST FIPS 180-4 examples and the additional SHA-256 vectors of the NIST CSRC example values
  it.each([
    ['the empty message', '', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['"abc"', 'abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    [
      'the 448-bit message',
      'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    ],
    [
      'the 896-bit message',
      'abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu',
      'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1',
    ],
    ['one million "a"', 'a'.repeat(1_000_000), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0'],
  ])('should match the NIST vector of %s', (_, message, expected) => {
    expect(hashOf(ascii(message))).toBe(expected);
  });

  it('should give the same digest byte by byte', () => {
    const message = ascii('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq');

    expect(hashOf(...Array.from(message, (byte) => Uint8Array.of(byte)))).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('should match Web Crypto for every length around the block and padding boundaries', async () => {
    const bytes = randomBytes(200);
    const lengths = Array.from({ length: bytes.length + 1 }, (_, length) => length);

    expect(lengths.map((length) => hashOf(bytes.subarray(0, length)))).toEqual(
      await Promise.all(lengths.map((length) => subtleOf(bytes.subarray(0, length)))),
    );
  });

  it('should match Web Crypto for random inputs split at random points', async () => {
    const inputs = Array.from({ length: 200 }, () => randomBytes(randomInt(0, 5000)));

    expect(inputs.map((input) => hashOf(...randomSplit(input)))).toEqual(await Promise.all(inputs.map(subtleOf)));
  });

  it('should hash only the bytes of offset views', () => {
    expect(hashOf(ascii('xxabcxx').subarray(2, 5))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('should leave the hasher usable after a digest', () => {
    const hasher = new Sha256().update(ascii('ab'));

    expect(bytesToHex(hasher.digest())).toBe(hashOf(ascii('ab')));
    expect(bytesToHex(hasher.digest())).toBe(hashOf(ascii('ab')));
    expect(bytesToHex(hasher.update(ascii('c')).digest())).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('should not keep the chunk it was fed', () => {
    const chunk = ascii('abc');
    const hasher = new Sha256().update(chunk);

    chunk.fill(0);

    expect(bytesToHex(hasher.digest())).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('should count a length over 2^32 bits', () => {
    // 512 MiB and 3 bytes: the bit length no longer fits in 32 bits
    const chunk = new Uint8Array(16 * 1024 * 1024);
    const chunks = [...Array.from({ length: 32 }, () => chunk), ascii('abc')];
    const expected = chunks.reduce((hash, part) => hash.update(part), createHash('sha256')).digest('hex');

    expect(hashOf(...chunks)).toBe(expected);
  }, 60_000);
});

describe('SHA-256 Of Content', () => {
  const bytes = randomBytes(300_000);
  const chunks = randomSplit(bytes);
  const expected = createHash('sha256').update(bytes).digest('hex');

  it.each<[string, () => Sha256.Content]>([
    ['a Blob', () => new Blob([bytes])],
    ['a ReadableStream', () => new Blob([bytes]).stream()],
    ['an iterable of chunks', () => chunks],
    [
      'an async iterable of chunks',
      async function* () {
        yield* chunks;
      },
    ],
  ])('should hash %s', async (_, content) => {
    expect(bytesToHex(await Sha256.of(content()))).toBe(expected);
  });

  it.each<[string, () => Sha256.Content]>([
    ['an empty Blob', () => new Blob([])],
    ['an empty ReadableStream', () => new Blob([]).stream()],
    ['an empty iterable', () => []],
  ])('should hash %s', async (_, content) => {
    expect(bytesToHex(await Sha256.of(content()))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('should read a Blob in slices', async () => {
    const blob = new Blob([new Uint8Array(Sha256.SLICE * 2 + 5).fill(7)]);
    const slice = jest.spyOn(blob, 'slice');

    expect(bytesToHex(await Sha256.of(blob))).toBe(await subtleOf(new Uint8Array(await blob.arrayBuffer())));
    expect(slice.mock.calls).toEqual([
      [0, Sha256.SLICE],
      [Sha256.SLICE, Sha256.SLICE * 2],
      [Sha256.SLICE * 2, Sha256.SLICE * 3],
    ]);
  });

  it('should release the stream and reject when reading fails', async () => {
    const stream = new ReadableStream<Uint8Array>({
      pull: (controller) => controller.error(new Error('gone')),
    });

    await expect(Sha256.of(stream)).rejects.toThrow('gone');
    expect(stream.locked).toBe(false);
  });
});
