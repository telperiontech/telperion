import { crc32, deflateRawSync } from 'node:zlib';

/** An entry of a {@link zipOf}, with what a tool would not write */
export interface ZipFile {
  path: string | Buffer;
  content?: string | Buffer;
  /** Its Unix mode with the type, e.g. `0o120777` of a symbolic link */
  mode?: number;
  stored?: boolean;
  /** Another path in its local header */
  localPath?: string;
  extra?: Buffer;
  /** Overrides what its central record says */
  claims?: Partial<{ flags: number; method: number; size: number; compressedSize: number; crc: number; offset: number }>;
}

/** The symbolic link's entry */
export const link = (path: string, target: string): ZipFile => ({ path, content: target, mode: 0o120777, stored: true });

const numbers = (...fields: (readonly [bytes: 2 | 4, value: number])[]) =>
  Buffer.concat(
    fields.map(([bytes, value]) => {
      const field = Buffer.alloc(bytes);
      field.writeUIntLE(value, 0, bytes);

      return field;
    }),
  );

/** A ZIP archive of these entries, as they are given */
export function zipOf(files: readonly ZipFile[], comment = ''): Buffer {
  const entries = files.map(file => {
    const { path, content = '', mode = 0o100644, stored = false, extra = Buffer.alloc(0), claims = {} } = file;
    const name = Buffer.from(path as string);
    const localName = Buffer.from(file.localPath ?? (name as never));
    const bytes = Buffer.from(content as string);
    const data = stored ? bytes : deflateRawSync(bytes);
    const method = stored ? 0 : 8;
    const local = Buffer.concat([
      numbers([4, 0x04034b50], [2, 20], [2, 0], [2, method], [4, 0], [4, crc32(bytes)], [4, data.length], [4, bytes.length], [2, localName.length], [2, 0]),
      localName,
      data,
    ]);

    return { name, mode, extra, local, facts: { flags: 0, method, crc: crc32(bytes), compressedSize: data.length, size: bytes.length, ...claims } };
  });
  const data = Buffer.concat(entries.map(({ local }) => local));
  const directory = Buffer.concat(
    entries.map(({ name, mode, extra, facts }, index) => {
      const offset = (facts as { offset?: number }).offset ?? entries.slice(0, index).reduce((sum, { local }) => sum + local.length, 0);

      return Buffer.concat([
        numbers([4, 0x02014b50], [2, (3 << 8) | 20], [2, 20], [2, facts.flags], [2, facts.method], [4, 0], [4, facts.crc], [4, facts.compressedSize], [4, facts.size]),
        numbers([2, name.length], [2, extra.length], [2, 0], [2, 0], [2, 0], [4, mode * 0x10000], [4, offset]),
        name,
        extra,
      ]);
    }),
  );
  const end = numbers([4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, directory.length], [4, data.length], [2, comment.length]);

  return Buffer.concat([data, directory, end, Buffer.from(comment)]);
}
