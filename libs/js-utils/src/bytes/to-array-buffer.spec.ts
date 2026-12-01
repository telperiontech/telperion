import { toArrayBuffer } from './to-array-buffer';

describe('To Array Buffer Function', () => {
  it('should copy only the bytes an offset view covers', () => {
    const source = new Uint8Array([1, 2, 3, 4, 5]);
    const view = source.subarray(1, 4);
    const buffer = toArrayBuffer(view);

    expect(buffer).toBeInstanceOf(ArrayBuffer);
    expect(buffer.byteLength).toBe(3);
    expect(new Uint8Array(buffer)).toEqual(new Uint8Array([2, 3, 4]));
  });

  it('should return an independent copy', () => {
    const source = new Uint8Array([1, 2, 3]);
    const buffer = toArrayBuffer(source);

    expect(buffer).not.toBe(source.buffer);

    source[0] = 9;
    new Uint8Array(buffer)[1] = 8;

    expect(new Uint8Array(buffer)).toEqual(new Uint8Array([1, 8, 3]));
    expect(source).toEqual(new Uint8Array([9, 2, 3]));
  });

  it('should copy the bytes of other views', () => {
    const words = new Uint16Array([0x0102, 0x0304]);
    const data = new DataView(words.buffer, 2, 2);

    expect(toArrayBuffer(words).byteLength).toBe(4);
    expect(new Uint8Array(toArrayBuffer(data))).toEqual(new Uint8Array(words.buffer, 2, 2));
  });

  it('should copy the bytes of a view over a SharedArrayBuffer into a plain ArrayBuffer', () => {
    const shared = new Uint8Array(new SharedArrayBuffer(4));
    shared.set([1, 2, 3, 4]);

    const buffer = toArrayBuffer(shared.subarray(2));

    expect(buffer).toBeInstanceOf(ArrayBuffer);
    expect(new Uint8Array(buffer)).toEqual(new Uint8Array([3, 4]));
  });
});
