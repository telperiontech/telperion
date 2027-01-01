import { buffer } from 'node:stream/consumers';
import { crc32, inflateRawSync } from 'node:zlib';

import type { ArtifactRange } from './artifact-storage';
import { SwiftRegistryError } from './swift-registry-error';

/** What an entry of a {@link ZipArchive} is */
export type ZipEntryKind = 'file' | 'folder' | 'link';

/**
 * An entry of a {@link ZipArchive}, as its central directory has it
 */
export interface ZipEntry {
  /** Its path, without the slash at the end of a folder's */
  path: string;
  kind: ZipEntryKind;
  /** Its name as it is written */
  name: Buffer;
  method: number;
  crc: number;
  compressedSize: number;
  size: number;
  /** Where its local header is */
  offset: number;
}

/** Reads a part of the archive */
export type ZipSource = (range: ArtifactRange) => NodeJS.ReadableStream;

/**
 * A ZIP archive that is read where it is stored: the list of its entries, and the content of small ones. The others
 * are never read, however large. What tools read in different ways (data around the archive, two names for an entry)
 * is refused.
 *
 * Internal to this entry point: not exported.
 */
export class ZipArchive {
  static readonly #END = { signature: 0x06054b50, size: 22, maxComment: 0xffff };
  static readonly #CENTRAL = { signature: 0x02014b50, size: 46 };
  static readonly #LOCAL = { signature: 0x04034b50, size: 30 };
  static readonly #MAX_DIRECTORY_BYTES = 16 * 1024 * 1024;
  static readonly #ENCRYPTED = 0x1;
  /** An extra field that gives an entry another name */
  static readonly #UNICODE_PATH = 0x7075;
  /** The Unix file types (`S_IFMT`) a package can hold; 0 when the archive has none */
  static readonly #KINDS: Readonly<Record<number, ZipEntryKind>> = { 0: 'file', 0o100000: 'file', 0o040000: 'folder', 0o120000: 'link' };
  static readonly #UNPACK: Readonly<Record<number, (data: Buffer, size: number) => Buffer>> = {
    0: data => data,
    8: (data, size) => inflateRawSync(data, { maxOutputLength: size + 1 }),
  };

  private constructor(
    /** All entries, in order */
    readonly entries: readonly ZipEntry[],
    private readonly source: ZipSource,
    /** Where the entries' data ends and the central directory begins */
    private readonly dataEnd: number,
  ) {}

  /**
   * @param source Reads the archive
   * @param size The archive's size in bytes
   * @returns The archive
   * @throws {SwiftRegistryError} **422** when it is none, or one that is not read here
   */
  static async open(source: ZipSource, size: number): Promise<ZipArchive> {
    const { signature, size: endSize, maxComment } = ZipArchive.#END;
    const tailStart = Math.max(0, size - endSize - maxComment);
    const tail = size < endSize ? Buffer.alloc(0) : await buffer(source({ start: tailStart, end: size - 1 }));
    // Its comment, if any, ends the archive
    const at = Array.from({ length: Math.max(0, tail.length - endSize + 1) }, (_, back) => tail.length - endSize - back).find(
      position => tail.readUInt32LE(position) === signature && tail.readUInt16LE(position + 20) === tail.length - endSize - position,
    );

    if (at === undefined) {
      throw ZipArchive.#refused('it is not a ZIP archive');
    }

    const disks = [tail.readUInt16LE(at + 4), tail.readUInt16LE(at + 6)];
    const [onDisk, count, length, start] = [tail.readUInt16LE(at + 8), tail.readUInt16LE(at + 10), tail.readUInt32LE(at + 12), tail.readUInt32LE(at + 16)];

    if (disks.some(disk => disk !== 0) || onDisk !== count || count === 0xffff || start + length !== tailStart + at) {
      throw ZipArchive.#refused('it is empty, in several parts, in the ZIP64 format, or has other data around it');
    }

    if (!count || length > ZipArchive.#MAX_DIRECTORY_BYTES) {
      throw ZipArchive.#refused(count ? 'the list of its files is too large' : 'it is empty');
    }

    return new ZipArchive(ZipArchive.#entries(await buffer(source({ start, end: start + length - 1 })), count), source, start);
  }

  static #refused(reason: string): SwiftRegistryError {
    return SwiftRegistryError.rejected(`The source archive can't be read: ${reason}`);
  }

  static #entries(directory: Buffer, count: number): ZipEntry[] {
    const position = { at: 0 };
    const entries = Array.from({ length: count }, () => {
      const { entry, length } = ZipArchive.#entry(directory.subarray(position.at));
      position.at += length;

      return entry;
    });

    if (position.at !== directory.length) {
      throw ZipArchive.#refused('the list of its files is damaged');
    }

    return entries;
  }

  static #entry(record: Buffer): { entry: ZipEntry; length: number } {
    const { signature, size } = ZipArchive.#CENTRAL;
    const [nameLength, extraLength, commentLength] = record.length >= size ? [28, 30, 32].map(at => record.readUInt16LE(at)) : [];
    const length = size + (nameLength ?? 0) + (extraLength ?? 0) + (commentLength ?? 0);

    if (!nameLength || extraLength === undefined || record.length < length || record.readUInt32LE(0) !== signature) {
      throw ZipArchive.#refused('the list of its files is damaged');
    }

    const name = record.subarray(size, size + nameLength);
    const path = ZipArchive.#pathOf(name);
    const kind = ZipArchive.#KINDS[(record.readUInt32LE(38) >>> 16) & 0o170000];
    const folder = path.endsWith('/');

    if (!kind || (folder ? kind === 'link' : kind === 'folder')) {
      throw ZipArchive.#refused(`${JSON.stringify(path)} is neither a file nor a folder nor a symbolic link`);
    }

    if (record.readUInt16LE(8) & ZipArchive.#ENCRYPTED) {
      throw ZipArchive.#refused('it is encrypted');
    }

    if (!ZipArchive.#sameName(record.subarray(size + nameLength, size + nameLength + extraLength), name)) {
      throw ZipArchive.#refused(`${JSON.stringify(path)} has two names`);
    }

    return {
      entry: {
        path: folder ? path.slice(0, -1) : path,
        kind: folder ? 'folder' : kind,
        name,
        method: record.readUInt16LE(10),
        crc: record.readUInt32LE(16),
        compressedSize: record.readUInt32LE(20),
        size: record.readUInt32LE(24),
        offset: record.readUInt32LE(42),
      },
      length,
    };
  }

  static #pathOf(name: Buffer): string {
    try {
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(name);
    } catch {
      throw ZipArchive.#refused('the name of a file is not UTF-8');
    }
  }

  /** Whether the extra fields give the entry no other name than its own */
  static #sameName(extra: Buffer, name: Buffer): boolean {
    for (let at = 0; at + 4 <= extra.length; at += 4 + extra.readUInt16LE(at + 2)) {
      // Behind its version and a checksum
      if (extra.readUInt16LE(at) === ZipArchive.#UNICODE_PATH && !extra.subarray(at + 9, at + 4 + extra.readUInt16LE(at + 2)).equals(name)) {
        return false;
      }
    }

    return true;
  }

  /**
   * @param entry An entry of this archive
   * @param limit The most bytes it may have
   * @returns Its content
   * @throws {SwiftRegistryError} **422** when it is larger, or damaged
   */
  async read(entry: ZipEntry, limit: number): Promise<Buffer> {
    const { signature, size: headerSize } = ZipArchive.#LOCAL;
    const { path, name, method, crc, compressedSize, size, offset } = entry;
    const unpack = ZipArchive.#UNPACK[method];

    if (size > limit || compressedSize > limit) {
      throw ZipArchive.#refused(`${JSON.stringify(path)} is larger than ${limit} bytes`);
    }

    if (!unpack) {
      throw ZipArchive.#refused(`${JSON.stringify(path)} is compressed in an unknown way`);
    }

    const damaged = () => ZipArchive.#refused(`${JSON.stringify(path)} is damaged`);
    const header = offset + headerSize <= this.dataEnd ? await buffer(this.source({ start: offset, end: offset + headerSize - 1 })) : undefined;
    const length = header ? headerSize + header.readUInt16LE(26) + header.readUInt16LE(28) + compressedSize : 0;

    if (header?.readUInt32LE(0) !== signature || header.readUInt16LE(8) !== method || offset + length > this.dataEnd) {
      throw damaged();
    }

    const record = await buffer(this.source({ start: offset, end: offset + length - 1 }));
    const content = ZipArchive.#attempt(() => unpack(record.subarray(length - compressedSize), size));
    const named = header.readUInt16LE(26) === name.length && record.subarray(headerSize, headerSize + name.length).equals(name);

    if (!named || content?.length !== size || crc32(content) !== crc) {
      throw damaged();
    }

    return content;
  }

  /** What is unpacked, or nothing when it can't be */
  static #attempt(unpack: () => Buffer): Buffer | undefined {
    try {
      return unpack();
    } catch {
      return undefined;
    }
  }
}
