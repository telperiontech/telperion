import { SwiftArchive } from './swift-archive';
import { MANIFEST } from '../../testing/swift-registry/swift-fixture';
import { link, type ZipFile, zipOf } from '../../testing/swift-registry/zip-fixture';
import { MemoryArtifactStorage } from './testing';

const ROOT: ZipFile = { path: 'sdk/', mode: 0o040755 };
const MAIN: ZipFile = { path: 'sdk/Package.swift', content: MANIFEST };

describe('SwiftArchive', () => {
  const read = async (archive: Buffer) => {
    const artifacts = new MemoryArtifactStorage();
    await artifacts.put('a.zip', archive);

    return SwiftArchive.manifests(artifacts, 'a.zip', archive.length);
  };
  const withFiles = (...files: ZipFile[]) => read(zipOf([ROOT, MAIN, ...files]));
  const manifest = (content: string | Buffer) => read(zipOf([ROOT, { ...MAIN, content }]));

  it('reads the manifests in the folder of the package only', async () => {
    const manifests = await withFiles(
      { path: 'sdk/Package@swift-5.10.swift', content: '// swift-tools-version: 5.10\n' },
      { path: 'sdk/Package@swift-next.swift', content: 'anything' },
      { path: 'sdk/Sources/Package.swift', content: 'anything' },
      { path: 'sdk/Package.resolved', content: '{}' },
    );

    expect(manifests.map(({ file, toolsVersion }) => [file, toolsVersion])).toEqual([
      ['Package.swift', '5.9'],
      ['Package@swift-5.10.swift', '5.10'],
    ]);
  });

  it('reads the tools version as swift does', async () => {
    const versionOf = (content: string) => manifest(content).then(([main]) => main?.toolsVersion);

    expect(await versionOf('// swift-tools-version:5.9')).toBe('5.9');
    expect(await versionOf('\n\n//swift-tools-version: 6.0.1\r\n')).toBe('6.0.1');
    expect(await versionOf('// Swift-Tools-Version: 5.9 ; experimental\n')).toBe('5.9');
  });

  it('reads stored and compressed files, an archive with a comment, and one without folders', async () => {
    expect(await read(zipOf([{ ...MAIN, stored: true }], 'made by a tool'))).toHaveLength(1);
  });

  it('accepts the symbolic links of a framework', async () => {
    const framework = 'sdk/Sdk.xcframework/macos/Sdk.framework';

    await expect(
      withFiles(
        { path: `${framework}/Versions/A/Sdk`, content: 'binary' },
        link(`${framework}/Versions/Current`, 'A'),
        link(`${framework}/Sdk`, 'Versions/Current/Sdk'),
        link('sdk/Sources/Shared', '../Shared'),
      ),
    ).resolves.toHaveLength(1);
  });

  it.each([
    ['../../etc', 'sdk/Sources/link'],
    ['..', 'sdk/link'],
    ['/etc/passwd', 'sdk/link'],
    ['a/../../..', 'sdk/Sources/link'],
    ['../a/../..', 'sdk/Sources/link'],
    ['', 'sdk/link'],
    ['a\\b', 'sdk/link'],
    ['a\0', 'sdk/link'],
    ['x'.repeat(1025), 'sdk/link'],
  ])('refuses the symbolic link to %j at %s', async (target, path) => {
    await expect(withFiles(link(path, target))).rejects.toMatchObject({ status: 422 });
  });

  it.each(['sdk/../x', '/sdk/x', 'sdk//x', 'sdk/./x', '../x', 'sdk\\x', 'sdk/a\nb', 'sdk/a\0b', `sdk/${'x'.repeat(1024)}`])('refuses the path %j', async path => {
    await expect(withFiles({ path })).rejects.toThrow('is not a safe path');
  });

  it('refuses more than the one folder', async () => {
    await expect(withFiles({ path: 'other/x' })).rejects.toThrow('the one folder');
    await expect(read(zipOf([{ path: 'Package.swift', content: MANIFEST }]))).rejects.toThrow('the one folder');
    await expect(read(zipOf([link('sdk', 'x'), MAIN]))).rejects.toThrow('the one folder');
  });

  it('refuses two files at one place', async () => {
    await expect(withFiles(MAIN)).rejects.toThrow('the same name');
    await expect(withFiles({ path: 'sdk/package.swift' })).rejects.toThrow('the same name');
    await expect(withFiles({ path: 'sdk/\u00e9' }, { path: 'sdk/e\u0301' })).rejects.toThrow('the same name');
    await expect(withFiles(link('sdk/a', 'Sources'), { path: 'sdk/A/b' })).rejects.toThrow('inside of something that is no folder');
  });

  it('refuses manifests that are not as swift needs them', async () => {
    await expect(manifest('import PackageDescription\n')).rejects.toThrow('does not begin with a swift-tools-version');
    await expect(manifest('// swift-tools-version:6\n')).rejects.toThrow('does not begin with a swift-tools-version');
    await expect(manifest(Buffer.from([0x2f, 0x2f, 0xff]))).rejects.toThrow('is not UTF-8');
    await expect(manifest('// swift-tools-version:5.9\n\0')).rejects.toThrow('is not UTF-8');
    await expect(manifest(`${MANIFEST}${' '.repeat(1024 * 1024)}`)).rejects.toThrow('is larger than');
    await expect(read(zipOf([ROOT, link('sdk/Package.swift', 'Other.swift')]))).rejects.toThrow('Package.swift is not a file');
    await expect(withFiles(...Array.from({ length: 33 }, (_, minor) => ({ path: `sdk/Package@swift-5.${minor}.swift`, content: `// swift-tools-version:5.${minor}` })))).rejects.toThrow('more than 32 manifests');
  });

  it('refuses manifests that swift could not tell apart', async () => {
    const of = (name: string, version: string) => ({ path: `sdk/Package@swift-${name}.swift`, content: `// swift-tools-version:${version}` });

    await expect(withFiles(of('6', '6.0'), of('5.10.0', '5.10'))).resolves.toHaveLength(3);
    await expect(withFiles(of('6', '5.10'))).rejects.toThrow('has to begin with the swift-tools-version of its name, not 5.10');
    await expect(withFiles(of('6', '6.0'), of('6.0', '6.0'))).rejects.toThrow('for the same tools version');
  });

  it('refuses archives that could be read in two ways', async () => {
    const whole = zipOf([ROOT, MAIN]);
    const patched = (at: number, value: number) => {
      const copy = Buffer.from(whole);
      copy.writeUInt16LE(value, copy.length - 22 + at);

      return copy;
    };
    const named = Buffer.from('other');
    const extra = Buffer.concat([Buffer.from([0x75, 0x70, 5 + named.length, 0, 1, 0, 0, 0, 0]), named]);

    await Promise.all(
      [
        Buffer.alloc(0),
        Buffer.alloc(100),
        Buffer.concat([Buffer.from('#!/bin/sh\n'), whole]),
        Buffer.concat([whole, Buffer.from('more')]),
        whole.subarray(0, -1),
        patched(4, 1),
        patched(8, 1),
        patched(10, 0),
        zipOf([]),
        zipOf([ROOT, { ...MAIN, localPath: 'sdk/Package.other' }]),
        zipOf([ROOT, { ...MAIN, extra }]),
        zipOf([ROOT, { ...MAIN, claims: { flags: 1 } }]),
        zipOf([ROOT, { ...MAIN, claims: { method: 12 } }]),
        zipOf([ROOT, { ...MAIN, claims: { crc: 1 } }]),
        zipOf([ROOT, { ...MAIN, claims: { size: 5 } }]),
        zipOf([ROOT, { ...MAIN, claims: { offset: 0 } }]),
        zipOf([ROOT, { ...MAIN, claims: { offset: 0xfffffff0 } }]),
        zipOf([ROOT, { ...MAIN, claims: { compressedSize: 900_000 } }]),
        zipOf([ROOT, { ...MAIN, mode: 0o020644 }]),
        zipOf([ROOT, { ...MAIN, mode: 0o040755 }]),
        zipOf([ROOT, MAIN, { path: Buffer.from([0x73, 0xff]) }]),
      ].map(archive => expect(read(archive)).rejects.toMatchObject({ status: 422 })),
    );
  });

  it('does not unpack a bomb', async () => {
    await expect(read(zipOf([ROOT, { ...MAIN, content: Buffer.alloc(50_000_000), claims: { size: 1000 } }]))).rejects.toThrow('is damaged');
    await expect(read(zipOf([ROOT, { ...MAIN, content: Buffer.alloc(50_000_000) }]))).rejects.toThrow('is larger than');
  });

  it('reads any bytes without another error', async () => {
    const whole = zipOf([ROOT, MAIN, link('sdk/a', 'b')]);

    await Promise.all(
      Array.from({ length: whole.length }, async (_, at) => {
        const copy = Buffer.from(whole);
        copy[at] = (copy[at] ?? 0) ^ 0xff;

        const outcome = await read(copy).catch((error: unknown) => error);

        expect(Array.isArray(outcome) || (outcome as { status?: number }).status === 422, `byte ${at}: ${String(outcome)}`).toBe(true);
      }),
    );
  });
});
